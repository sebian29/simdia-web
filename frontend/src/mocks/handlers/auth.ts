import { http, HttpResponse } from 'msw';
import type { components } from '#lib/api/schema.d.ts';
import { cekEmail, cekNip, cekPassword, cekWajib } from '#lib/validasi.ts';
import { db, type AkunMock } from '../db.ts';
import { akunSesi, hakEfektif, unitBerlaku } from './akses.ts';
import { catat } from './audit.ts';
import { badan, galat, tidakSah } from './galat.ts';

type Skema = components['schemas'];

const MASA_TOKEN = 30 * 60_000;
const FOTO_SAH = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const TEMA = ['sistem', 'terang', 'gelap'];
const AKSEN = ['hijau', 'biru', 'ungu', 'jingga'];

const BEBAS_SAAT_WAJIB_GANTI = [
	'/api/auth/csrf',
	'/api/auth/saya',
	'/api/auth/ganti-password',
	'/api/auth/logout'
];

const STATUS_DITOLAK = {
	MENUNGGU: ['MENUNGGU_PERSETUJUAN', 'Akun Anda masih menunggu persetujuan administrator'],
	DITOLAK: ['AKUN_DITOLAK', 'Pendaftaran akun Anda ditolak'],
	NONAKTIF: ['AKUN_NONAKTIF', 'Akun Anda dinonaktifkan']
} as const;

const akunEmail = (email: string) =>
	db.data.pengguna.find((p) => p.email.toLowerCase() === email.toLowerCase());

function saya(akun: AkunMock): Skema['Saya'] {
	return {
		id: akun.id,
		nama: akun.nama,
		email: akun.email,
		nip: akun.nip,
		foto: akun.foto ?? null,
		preferensi: akun.preferensi ?? { tema: 'sistem', aksen: 'hijau', padat: false },
		peran: akun.peran,
		hak: hakEfektif(akun),
		wajibGantiPassword: akun.wajibGantiPassword
	};
}

const kosong = (status: 202 | 204) => new HttpResponse(null, { status });

export const auth = [
	// Tanpa balasan, permintaan diteruskan ke handler berikutnya.
	http.all('*/api/*', ({ request }) => {
		const { pathname } = new URL(request.url);
		// Pola di atas juga cocok dengan modul dev seperti /src/lib/api/client.ts.
		if (!pathname.startsWith('/api/')) return;
		// Dari daftar bebas, /api/auth/saya hanya untuk dibaca.
		const ubahSaya = pathname === '/api/auth/saya' && request.method === 'PATCH';
		if (BEBAS_SAAT_WAJIB_GANTI.includes(pathname) && !ubahSaya) return;
		if (akunSesi()?.wajibGantiPassword) {
			return galat(403, 'WAJIB_GANTI_PASSWORD', 'Ganti password awal terlebih dahulu');
		}
	}),

	http.get('*/api/auth/csrf', () => kosong(204)),

	http.get('*/api/auth/saya', () => {
		const akun = akunSesi();
		if (!akun) return galat(401, 'BELUM_MASUK', 'Silakan masuk');
		return HttpResponse.json(saya(akun));
	}),

	http.patch('*/api/auth/saya', async ({ request }) => {
		const akun = akunSesi();
		if (!akun) return galat(401, 'BELUM_MASUK', 'Silakan masuk');

		const { foto, preferensi } = await badan<Skema['ProfilInput']>(request);
		const salah = tidakSah({
			foto:
				!foto || (FOTO_SAH.test(foto) && foto.length <= 200_000)
					? null
					: 'Foto harus gambar JPEG, PNG, atau WebP yang kecil',
			preferensi:
				!preferensi ||
				(TEMA.includes(preferensi.tema) &&
					AKSEN.includes(preferensi.aksen) &&
					typeof preferensi.padat === 'boolean')
					? null
					: 'Pilihan tampilan tidak dikenal'
		});
		if (salah) return salah;

		if (foto !== undefined) akun.foto = foto;
		if (preferensi) akun.preferensi = preferensi;
		db.simpan();
		return HttpResponse.json(saya(akun));
	}),

	http.post('*/api/auth/login', async ({ request }) => {
		const { email, password } = await badan<Skema['LoginInput']>(request);
		const akun = akunEmail(email);
		if (!akun || akun.password !== password) {
			// Teks yang diketik tidak disimpan: bisa saja password yang salah tempat.
			catat('LOGIN_GAGAL', 'sesi', akun?.id ?? null, null, null, akun?.email ?? '(tidak dikenal)');
			db.simpan();
			return galat(401, 'KREDENSIAL_SALAH', 'Email atau password salah');
		}
		if (akun.status !== 'AKTIF') {
			const [kode, pesan] = STATUS_DITOLAK[akun.status];
			catat('LOGIN_GAGAL', 'sesi', akun.id, null, { kode }, akun.email);
			db.simpan();
			return galat(403, kode, pesan);
		}

		db.data.sesiPenggunaId = akun.id;
		catat('LOGIN_BERHASIL', 'sesi', akun.id);
		db.simpan();
		return HttpResponse.json(saya(akun));
	}),

	http.post('*/api/auth/logout', () => {
		const akun = akunSesi();
		if (!akun) return galat(401, 'BELUM_MASUK', 'Silakan masuk');
		catat('LOGOUT', 'sesi', akun.id);
		db.data.sesiPenggunaId = null;
		db.simpan();
		return kosong(204);
	}),

	http.get('*/api/publik/unit', () =>
		HttpResponse.json(
			db.data.unit.filter((u) => unitBerlaku(u.id)).map(({ id, nama }) => ({ id, nama }))
		)
	),

	http.post('*/api/auth/register', async ({ request }) => {
		const { nama, nip, email, unitId, password } = await badan<Skema['RegisterInput']>(request);
		const unit = db.data.unit.find((u) => u.id === unitId && unitBerlaku(u.id));
		const salah = tidakSah({
			nama: cekWajib(nama),
			nip: cekNip(nip),
			email: cekEmail(email),
			unitId: unit ? null : 'Pilih unit kerja',
			password: cekPassword(password)
		});
		if (salah) return salah;

		// Email terdaftar dibalas sama, supaya keberadaannya tidak bocor.
		if (!akunEmail(email)) {
			const id = crypto.randomUUID();
			db.data.pengguna.push({
				id,
				nama,
				nip,
				email,
				unitId,
				unitNama: unit!.nama,
				status: 'MENUNGGU',
				peran: [],
				password,
				wajibGantiPassword: false
			});
			catat('PENGGUNA_DIDAFTARKAN', 'pengguna', id, null, { status: 'MENUNGGU', unitId }, email);
			db.simpan();
		}
		return kosong(202);
	}),

	http.post('*/api/auth/lupa-password', async ({ request }) => {
		const { email } = await badan<Skema['LupaPasswordInput']>(request);
		const salah = tidakSah({ email: cekEmail(email) });
		if (salah) return salah;

		// Tidak ada email di mock; tautannya dibaca dari `tokenReset` di penyimpanan.
		const akun = akunEmail(email);
		if (akun?.status === 'AKTIF') {
			db.data.tokenReset.push({
				token: crypto.randomUUID(),
				penggunaId: akun.id,
				berlakuSampai: Date.now() + MASA_TOKEN
			});
			catat('PASSWORD_RESET_DIMINTA', 'pengguna', akun.id, null, null, akun.email);
			db.simpan();
		}
		return kosong(202);
	}),

	http.post('*/api/auth/reset-password', async ({ request }) => {
		const { token, password } = await badan<Skema['ResetPasswordInput']>(request);
		const salah = tidakSah({ password: cekPassword(password) });
		if (salah) return salah;

		const tiket = db.data.tokenReset.find(
			(t) => t.token === token && t.berlakuSampai > Date.now()
		);
		const akun = db.data.pengguna.find((p) => p.id === tiket?.penggunaId);
		if (!akun) {
			return galat(422, 'TOKEN_TIDAK_SAH', 'Tautan reset salah, sudah dipakai, atau kedaluwarsa');
		}

		const sama = tidakSah({
			password: password === akun.password ? 'Harus berbeda dari password lama' : null
		});
		if (sama) return sama;

		akun.password = password;
		akun.wajibGantiPassword = false;
		db.data.tokenReset = db.data.tokenReset.filter((t) => t.penggunaId !== akun.id);
		if (db.data.sesiPenggunaId === akun.id) db.data.sesiPenggunaId = null;
		catat('PASSWORD_DIRESET', 'pengguna', akun.id, null, null, akun.email);
		db.simpan();
		return kosong(204);
	}),

	http.post('*/api/auth/ganti-password', async ({ request }) => {
		const akun = akunSesi();
		if (!akun) return galat(401, 'BELUM_MASUK', 'Silakan masuk');

		const { passwordLama, passwordBaru } = await badan<Skema['GantiPasswordInput']>(request);
		const salah = tidakSah({
			passwordLama: passwordLama === akun.password ? null : 'Password lama salah',
			passwordBaru:
				cekPassword(passwordBaru) ??
				(passwordBaru === akun.password ? 'Harus berbeda dari password lama' : null)
		});
		if (salah) return salah;

		akun.password = passwordBaru;
		akun.wajibGantiPassword = false;
		catat('PASSWORD_DIGANTI', 'pengguna', akun.id);
		db.simpan();
		return kosong(204);
	})
];
