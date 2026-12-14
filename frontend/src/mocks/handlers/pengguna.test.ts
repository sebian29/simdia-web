import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { ambil, api } from '../../lib/api/client.ts';
import { db } from '../db.ts';
import { server } from '../server.ts';

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => db.reset());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const sebagai = (id: string) => (db.data.sesiPenggunaId = id);
const akun = (id: string) => db.data.pengguna.find((p) => p.id === id)!;

const daftar = (query: { halaman?: number; ukuran?: number; cari?: string } = {}) =>
	ambil(api.GET('/api/pengguna', { params: { query } }));
const setujui = (id: string, peran = 'PENGURUS_PEMBANTU', unitId = 'u-kuasa-a') =>
	ambil(
		api.POST('/api/pengguna/{id}/setujui', { params: { path: { id } }, body: { peran, unitId } })
	);
const tolak = (id: string) =>
	ambil(api.POST('/api/pengguna/{id}/tolak', { params: { path: { id } } }));
const nonaktifkan = (id: string) =>
	ambil(api.POST('/api/pengguna/{id}/nonaktifkan', { params: { path: { id } } }));
const ubahPeran = (id: string, peran: { kode: string; unitId: string }[]) =>
	ambil(api.PUT('/api/pengguna/{id}/peran', { params: { path: { id } }, body: { peran } }));

function pendaftar(unitId = 'u-kuasa-a') {
	const id = `p-baru-${unitId}`;
	db.data.pengguna.push({
		id,
		nama: 'Pendaftar Baru',
		nip: '199001012015011001',
		email: `${id}@contoh.test`,
		unitId,
		unitNama: db.data.unit.find((u) => u.id === unitId)!.nama,
		status: 'MENUNGGU',
		peran: [],
		password: 'sandi-panjang-123',
		wajibGantiPassword: false
	});
	return id;
}

/** p-pengguna dijadikan administrator yang cakupannya hanya Dinas Contoh A. */
function adminDinasA() {
	akun('p-pengguna').peran = [
		{ kode: 'ADMINISTRATOR', unitId: 'u-dinas-a', unitNama: 'Dinas Contoh A' }
	];
	sebagai('p-pengguna');
}

const semuaTindakan = () => [
	daftar(),
	setujui('p-auditor'),
	tolak('p-auditor'),
	nonaktifkan('p-auditor'),
	ubahPeran('p-auditor', [])
];

test('tanpa sesi semua endpoint membalas 401', async () => {
	for (const permintaan of semuaTindakan()) {
		await expect(permintaan).rejects.toMatchObject({ status: 401, kode: 'BELUM_MASUK' });
	}
});

test('tanpa hak semua endpoint membalas 403 dan data tidak berubah', async () => {
	sebagai('p-pembantu');
	const sebelum = structuredClone(db.data.pengguna);

	for (const permintaan of semuaTindakan()) {
		await expect(permintaan).rejects.toMatchObject({ status: 403, kode: 'TIDAK_BERHAK' });
	}
	expect(db.data.pengguna).toEqual(sebelum);
	expect(db.data.audit).toHaveLength(0);
});

test('hak baca saja tidak boleh mengubah', async () => {
	sebagai('p-auditor');

	await expect(daftar()).resolves.toMatchObject({ total: 6 });
	await expect(nonaktifkan('p-pimpinan')).rejects.toMatchObject({ kode: 'TIDAK_BERHAK' });
});

test('daftar tidak memuat password, berhalaman, bisa dicari, yang menunggu lebih dulu', async () => {
	sebagai('p-admin');
	const id = pendaftar();

	const satu = await daftar({ ukuran: 2 });
	expect(satu.total).toBe(7);
	expect(satu.data).toHaveLength(2);
	expect(satu.data[0].id).toBe(id);
	expect(JSON.stringify(await daftar())).not.toMatch(/password|sandi/i);
	await expect(daftar({ ukuran: 2, halaman: 4 })).resolves.toMatchObject({
		data: [expect.anything()]
	});
	await expect(daftar({ cari: 'PIMPINAN' })).resolves.toMatchObject({ total: 1 });
});

test('setujui menjadikan akun AKTIF dengan satu peran dan akun bisa masuk', async () => {
	sebagai('p-admin');
	const id = pendaftar();

	await expect(setujui(id)).resolves.toMatchObject({
		status: 'AKTIF',
		peran: [{ kode: 'PENGURUS_PEMBANTU', unitId: 'u-kuasa-a', unitNama: 'UPT Contoh A' }]
	});
	await expect(
		ambil(
			api.POST('/api/auth/login', {
				body: { email: akun(id).email, password: 'sandi-panjang-123' }
			})
		)
	).resolves.toMatchObject({ id });
});

test('setujui dan tolak hanya untuk akun MENUNGGU', async () => {
	sebagai('p-admin');

	await expect(setujui('p-pimpinan')).rejects.toMatchObject({
		status: 409,
		kode: 'STATUS_TIDAK_SESUAI'
	});
	await expect(tolak('p-pimpinan')).rejects.toMatchObject({ kode: 'STATUS_TIDAK_SESUAI' });
	await expect(tolak(pendaftar())).resolves.toMatchObject({ status: 'DITOLAK' });
});

test('setujui dengan peran atau unit tidak dikenal dibalas 400', async () => {
	sebagai('p-admin');

	await expect(setujui(pendaftar(), 'TAK_ADA', 'u-tak-ada')).rejects.toMatchObject({
		status: 400,
		errors: { peran: 'Pilih peran', unitId: 'Pilih unit kerja' }
	});
});

test('akun tak dikenal dibalas 404', async () => {
	sebagai('p-admin');

	await expect(nonaktifkan('p-tak-ada')).rejects.toMatchObject({
		status: 404,
		kode: 'TIDAK_DITEMUKAN'
	});
});

describe('cakupan unit', () => {
	test('daftar hanya memuat unit itu dan turunannya', async () => {
		adminDinasA();

		const { data } = await daftar();

		expect(data.map((p) => p.id).sort()).toEqual(['p-pembantu', 'p-pengguna', 'p-pimpinan']);
	});

	test('boleh menyetujui di dalam cakupan', async () => {
		adminDinasA();

		await expect(setujui(pendaftar('u-kuasa-a'))).resolves.toMatchObject({ status: 'AKTIF' });
	});

	test('menolak akun di luar cakupan', async () => {
		const id = pendaftar('u-kuasa-b');
		adminDinasA();

		for (const permintaan of [
			setujui(id, 'PENGURUS_PEMBANTU', 'u-kuasa-a'),
			tolak(id),
			nonaktifkan('p-admin'),
			ubahPeran('p-auditor', [])
		]) {
			await expect(permintaan).rejects.toMatchObject({ status: 403, kode: 'TIDAK_BERHAK' });
		}
		expect(akun(id).status).toBe('MENUNGGU');
	});

	test('menolak memberi peran di unit di luar cakupan', async () => {
		const id = pendaftar('u-kuasa-a');
		adminDinasA();

		await expect(setujui(id, 'PENGURUS_PEMBANTU', 'u-kuasa-b')).rejects.toMatchObject({
			status: 403
		});
		await expect(
			ubahPeran('p-pimpinan', [{ kode: 'PIMPINAN', unitId: 'u-pemda' }])
		).rejects.toMatchObject({ status: 403 });
	});

	test('menolak mencabut peran yang berada di luar cakupan', async () => {
		akun('p-pimpinan').peran.push({
			kode: 'PIMPINAN',
			unitId: 'u-dinas-b',
			unitNama: 'Dinas Contoh B'
		});
		adminDinasA();

		await expect(ubahPeran('p-pimpinan', [])).rejects.toMatchObject({ status: 403 });
		await expect(nonaktifkan('p-pimpinan')).rejects.toMatchObject({ status: 403 });
		expect(akun('p-pimpinan').peran).toHaveLength(2);
	});
});

test('nonaktifkan mencabut token reset dan hanya untuk akun aktif', async () => {
	db.data.tokenReset.push({ token: 't', penggunaId: 'p-pimpinan', berlakuSampai: 1 });
	sebagai('p-admin');

	await expect(nonaktifkan('p-pimpinan')).resolves.toMatchObject({ status: 'NONAKTIF' });
	expect(db.data.tokenReset).toHaveLength(0);
	await expect(nonaktifkan('p-pimpinan')).rejects.toMatchObject({ status: 409 });
});

test('ubah peran mengganti seluruh peran dan membuang yang kembar', async () => {
	sebagai('p-admin');
	const peran = { kode: 'AUDITOR', unitId: 'u-pemda' };

	await expect(ubahPeran('p-pimpinan', [peran, peran])).resolves.toMatchObject({
		peran: [{ ...peran, unitNama: 'Pemerintah Daerah Contoh' }]
	});
	await expect(
		ubahPeran('p-pimpinan', [{ kode: 'TAK_ADA', unitId: 'u-pemda' }])
	).rejects.toMatchObject({ status: 400, errors: { 'peran[0].kode': 'Pilih peran' } });
});

describe('administrator terakhir', () => {
	const ditolak = { status: 422, kode: 'ADMIN_TERAKHIR' };

	test('tidak bisa dinonaktifkan atau dicabut perannya', async () => {
		sebagai('p-admin');

		await expect(nonaktifkan('p-admin')).rejects.toMatchObject(ditolak);
		await expect(ubahPeran('p-admin', [])).rejects.toMatchObject(ditolak);
		await expect(
			ubahPeran('p-admin', [{ kode: 'ADMINISTRATOR', unitId: 'u-dinas-a' }])
		).rejects.toMatchObject(ditolak);
		expect(akun('p-admin')).toMatchObject({ status: 'AKTIF', peran: [{ unitId: 'u-pemda' }] });
	});

	test('administrator nonaktif tidak dihitung', async () => {
		akun('p-pengelola').peran = akun('p-admin').peran;
		akun('p-pengelola').status = 'NONAKTIF';
		sebagai('p-admin');

		await expect(nonaktifkan('p-admin')).rejects.toMatchObject(ditolak);
	});

	test('boleh bila masih ada administrator aktif lain', async () => {
		sebagai('p-admin');
		await ubahPeran('p-pengelola', [{ kode: 'ADMINISTRATOR', unitId: 'u-pemda' }]);

		await expect(nonaktifkan('p-admin')).resolves.toMatchObject({ status: 'NONAKTIF' });
		expect(db.data.sesiPenggunaId).toBeNull();
		expect(db.data.audit.at(-1)).toMatchObject({
			aksi: 'PENGGUNA_DINONAKTIFKAN',
			pelaku: 'admin@contoh.test'
		});
	});
});

describe('peran', () => {
	const baru = { kode: 'PEMERIKSA', nama: 'Pemeriksa', hak: ['audit:baca' as const] };
	const buat = (body = baru) => ambil(api.POST('/api/peran', { body }));
	const ubah = (id: string, body: typeof baru) =>
		ambil(api.PUT('/api/peran/{id}', { params: { path: { id } }, body }));

	test('daftar terbuka untuk pengguna:baca, hak lain 403', async () => {
		sebagai('p-auditor');
		await expect(ambil(api.GET('/api/peran'))).resolves.toMatchObject({ total: 6 });
		await expect(ambil(api.GET('/api/hak'))).rejects.toMatchObject({ status: 403 });
		await expect(buat()).rejects.toMatchObject({ status: 403 });
		sebagai('p-pembantu');
		await expect(ambil(api.GET('/api/peran'))).rejects.toMatchObject({ status: 403 });
	});

	test('hak memuat seluruh hak', async () => {
		sebagai('p-admin');

		await expect(ambil(api.GET('/api/hak'))).resolves.toHaveLength(23);
	});

	test('buat dan ubah, kode ganda ditolak, kode baru ikut di pengguna', async () => {
		sebagai('p-admin');
		const peran = await buat();

		await expect(buat()).rejects.toMatchObject({ status: 409, kode: 'KODE_GANDA' });
		await ubahPeran('p-pimpinan', [{ kode: 'PEMERIKSA', unitId: 'u-pemda' }]);
		await expect(ubah(peran.id, { ...baru, kode: 'PENILIK' })).resolves.toMatchObject({
			kode: 'PENILIK'
		});
		expect(akun('p-pimpinan').peran[0].kode).toBe('PENILIK');
	});

	test('isian salah dibalas 400', async () => {
		sebagai('p-admin');

		await expect(buat({ kode: 'huruf kecil', nama: ' ', hak: [] })).rejects.toMatchObject({
			status: 400,
			errors: { kode: expect.any(String), nama: 'Wajib diisi' }
		});
	});

	test('peran ADMINISTRATOR tidak boleh kehilangan kode atau hak pengelolaan', async () => {
		sebagai('p-admin');
		const admin = db.data.peran.find((p) => p.kode === 'ADMINISTRATOR')!;
		const isi = { kode: admin.kode, nama: admin.nama, hak: [...admin.hak] };

		for (const ubahan of [
			{ ...isi, kode: 'LAIN' },
			{ ...isi, hak: isi.hak.filter((h) => h !== 'pengguna:kelola') },
			{ ...isi, hak: isi.hak.filter((h) => h !== 'peran:kelola') }
		]) {
			await expect(ubah(admin.id, ubahan as typeof baru)).rejects.toMatchObject({
				status: 422,
				kode: 'ADMIN_TERAKHIR'
			});
		}
	});
});

describe('unit', () => {
	const unit = () => ambil(api.GET('/api/unit'));

	test('hanya unit dalam cakupan', async () => {
		adminDinasA();

		expect((await unit()).map((u) => u.id)).toEqual(['u-dinas-a', 'u-kuasa-a']);
	});

	test('tanpa sesi 401', async () => {
		await expect(unit()).rejects.toMatchObject({ status: 401 });
	});
});

describe('batas pemberian hak (R25)', () => {
	const tolak403 = { status: 403, kode: 'TIDAK_BERHAK' };
	const peranDinasA = (kode: string, unitId = 'u-dinas-a') => ({ kode, unitId });
	const beri = (id: string, kode: string, unitId = 'u-dinas-a') => {
		const unitNama = db.data.unit.find((u) => u.id === unitId)!.nama;
		akun(id).peran.push({ kode, unitId, unitNama });
	};

	test('admin bercakupan tidak bisa memberi peran dengan hak administratif yang tak dimilikinya', async () => {
		const id = pendaftar();
		adminDinasA();

		for (const kode of ['ADMINISTRATOR', 'PENGURUS_PENGELOLA', 'AUDITOR']) {
			await expect(setujui(id, kode, 'u-kuasa-a')).rejects.toMatchObject(tolak403);
			await expect(ubahPeran('p-pimpinan', [peranDinasA(kode)])).rejects.toMatchObject(tolak403);
		}
		expect(akun(id).status).toBe('MENUNGGU');
		expect(akun('p-pimpinan').peran.map((r) => r.kode)).toEqual(['PIMPINAN']);
		expect(db.data.audit).toHaveLength(0);
	});

	test('hak operasional tidak membatasi pemberian peran', async () => {
		adminDinasA();

		await expect(
			ubahPeran('p-pimpinan', [peranDinasA('PENGURUS_PENGGUNA')])
		).resolves.toMatchObject({ peran: [{ kode: 'PENGURUS_PENGGUNA' }] });
	});

	test('tidak bisa memberi hak ke diri sendiri', async () => {
		adminDinasA();
		const lama = peranDinasA('ADMINISTRATOR');

		for (const tambahan of [
			peranDinasA('AUDITOR'),
			peranDinasA('ADMINISTRATOR', 'u-kuasa-a'),
			peranDinasA('PENGURUS_PENGELOLA')
		]) {
			await expect(ubahPeran('p-pengguna', [lama, tambahan])).rejects.toMatchObject(tolak403);
		}
		await expect(
			ubahPeran('p-pengguna', [lama, peranDinasA('PIMPINAN')])
		).resolves.toMatchObject({ status: 'AKTIF' });
	});

	test('tidak bisa mencabut peran yang tidak boleh diberikan', async () => {
		beri('p-pimpinan', 'ADMINISTRATOR');
		adminDinasA();

		await expect(ubahPeran('p-pimpinan', [peranDinasA('PIMPINAN')])).rejects.toMatchObject(
			tolak403
		);
	});

	test('tidak bisa mengelola pengguna yang hak administratifnya lebih tinggi', async () => {
		beri('p-pimpinan', 'PENGURUS_PENGELOLA');
		const id = pendaftar();
		beri(id, 'PENGURUS_PENGELOLA', 'u-kuasa-a');
		adminDinasA();

		for (const permintaan of [
			() => setujui(id, 'PENGURUS_PEMBANTU'),
			() => tolak(id),
			() => nonaktifkan('p-pimpinan'),
			() => ubahPeran('p-pimpinan', akun('p-pimpinan').peran)
		]) {
			await expect(permintaan()).rejects.toMatchObject(tolak403);
		}
		expect(akun('p-pimpinan').status).toBe('AKTIF');
		expect(akun(id).status).toBe('MENUNGGU');
	});

	test('administrator pusat boleh memberi dan mengelola peran apa pun', async () => {
		sebagai('p-admin');

		await expect(
			ubahPeran('p-pengelola', [{ kode: 'ADMINISTRATOR', unitId: 'u-pemda' }])
		).resolves.toMatchObject({ status: 'AKTIF' });
		// PENGURUS_PENGELOLA membawa periode:kelola yang tidak dimiliki ADMINISTRATOR.
		await expect(
			ubahPeran('p-pimpinan', [{ kode: 'PENGURUS_PENGELOLA', unitId: 'u-pemda' }])
		).resolves.toBeDefined();
		await expect(nonaktifkan('p-pimpinan')).resolves.toMatchObject({ status: 'NONAKTIF' });
	});
});

describe('hak yang hanya berlaku di unit puncak', () => {
	const saya = () => ambil(api.GET('/api/auth/saya'));
	const isi = { kode: 'BARU', nama: 'Baru', hak: [] };

	test('admin bercakupan tidak bisa mengubah peran dan tidak mendapat menunya', async () => {
		adminDinasA();
		const id = { params: { path: { id: 'r-pimpinan' } } };

		for (const permintaan of [
			ambil(api.POST('/api/peran', { body: isi })),
			ambil(api.PUT('/api/peran/{id}', { ...id, body: { ...isi, kode: 'PIMPINAN' } })),
			ambil(api.GET('/api/hak'))
		]) {
			await expect(permintaan).rejects.toMatchObject({ status: 403, kode: 'TIDAK_BERHAK' });
		}
		const { hak } = await saya();
		expect(hak).toContain('pengguna:kelola');
		expect(hak).not.toContain('peran:kelola');
		expect(hak).not.toContain('audit:baca');
	});

	test('pemegang audit:baca di bawah unit puncak tidak bisa membaca audit', async () => {
		akun('p-pimpinan').peran = [
			{ kode: 'AUDITOR', unitId: 'u-dinas-a', unitNama: 'Dinas Contoh A' }
		];
		sebagai('p-pimpinan');

		await expect(ambil(api.GET('/api/audit'))).rejects.toMatchObject({
			status: 403,
			kode: 'TIDAK_BERHAK'
		});
		expect((await saya()).hak).not.toContain('audit:baca');
	});

	test('di unit puncak keduanya berlaku', async () => {
		sebagai('p-admin');

		expect((await saya()).hak).toEqual(
			expect.arrayContaining(['peran:kelola', 'audit:baca'])
		);
	});
});

describe('badan yang bentuknya salah', () => {
	test.each([undefined, null, 'AUDITOR', {}, [null], ['AUDITOR']])(
		'peran pengguna %j dibalas 400',
		async (peran) => {
			sebagai('p-admin');

			await expect(ubahPeran('p-pimpinan', peran as never)).rejects.toMatchObject({
				status: 400,
				kode: 'VALIDASI',
				errors: { peran: 'Daftar peran tidak sah' }
			});
			expect(akun('p-pimpinan').peran).toHaveLength(1);
		}
	);

	test('peran tanpa hak, kode, atau nama dibalas 400', async () => {
		sebagai('p-admin');
		const rusak = {} as never;

		for (const permintaan of [
			ambil(api.POST('/api/peran', { body: rusak })),
			ambil(api.PUT('/api/peran/{id}', { params: { path: { id: 'r-pimpinan' } }, body: rusak }))
		]) {
			await expect(permintaan).rejects.toMatchObject({
				status: 400,
				kode: 'VALIDASI',
				errors: {
					kode: expect.any(String),
					nama: 'Wajib diisi',
					hak: 'Hak tidak dikenal'
				}
			});
		}
	});
});

test('pengguna hanya dikirim dengan isian yang diizinkan', async () => {
	Object.assign(akun('p-pimpinan'), { rahasiaBaru: 'jangan-keluar' });
	sebagai('p-admin');

	const { data } = await daftar({ cari: 'pimpinan' });

	expect(Object.keys(data[0]).sort()).toEqual(
		['email', 'id', 'nama', 'nip', 'peran', 'status', 'unitId', 'unitNama']
	);
});
