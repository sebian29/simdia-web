<script lang="ts">
	import { identitas } from '#lib/identitas.svelte.ts';
	import { ke } from '#lib/alamat.ts';
	import { ambil, api, GalatApi } from '#lib/api/client.ts';
	import { sesi, siapkanCsrf } from '#lib/auth.svelte.ts';
	import Avatar from '#lib/komponen/Avatar.svelte';
	import { judulPeran } from '#lib/peran.ts';
	import { tema, type Preferensi } from '#lib/tema.svelte.ts';
	import KepalaHalaman from '#lib/komponen/KepalaHalaman.svelte';

	const TEMA: [Preferensi['tema'], string][] = [
		['terang', 'Terang'],
		['gelap', 'Gelap'],
		['sistem', 'Ikuti perangkat']
	];
	const AKSEN: [Preferensi['aksen'], string][] = [
		['hijau', 'Hijau'],
		['biru', 'Biru'],
		['ungu', 'Ungu'],
		['jingga', 'Jingga']
	];
	/** Sisi foto sesudah diperkecil. */
	const SISI = 256;

	let saya = $derived(sesi.saya!);
	let pesan = $state('');
	let galat = $state('');

	async function jalankan(aksi: () => Promise<void>, berhasil: string) {
		pesan = galat = '';
		try {
			await aksi();
			pesan = berhasil;
		} catch (sebab) {
			if (!(sebab instanceof GalatApi)) throw sebab;
			galat = sebab.message;
		}
	}

	async function simpanFoto(foto: string | null) {
		await siapkanCsrf();
		sesi.saya = await ambil(api.PATCH('/api/auth/saya', { body: { foto } }));
	}

	/** Potong tengah menjadi persegi kecil, supaya yang disimpan ringan. */
	async function perkecil(berkas: File): Promise<string> {
		const gambar = await createImageBitmap(berkas);
		const sisi = Math.min(gambar.width, gambar.height);
		const kanvas = document.createElement('canvas');
		kanvas.width = kanvas.height = SISI;
		kanvas
			.getContext('2d')!
			.drawImage(
				gambar,
				(gambar.width - sisi) / 2,
				(gambar.height - sisi) / 2,
				sisi,
				sisi,
				0,
				0,
				SISI,
				SISI
			);
		return kanvas.toDataURL('image/jpeg', 0.85);
	}

	async function pilihFoto(event: Event & { currentTarget: HTMLInputElement }) {
		const isian = event.currentTarget;
		const berkas = isian.files?.[0];
		isian.value = '';
		if (!berkas) return;
		pesan = '';
		galat = '';
		if (berkas.size > 5 * 1024 * 1024) {
			galat = 'Ukuran berkas paling besar 5 MB';
			return;
		}
		let foto: string;
		try {
			foto = await perkecil(berkas);
		} catch {
			galat = 'Berkas itu bukan gambar yang bisa dibaca';
			return;
		}
		await jalankan(() => simpanFoto(foto), 'Foto profil disimpan');
	}

	const atur = (ubahan: Partial<Preferensi>) =>
		jalankan(() => tema.simpan(ubahan), 'Pengaturan tampilan disimpan');
</script>

<svelte:head><title>Profil saya - {identitas.nama}</title></svelte:head>

<KepalaHalaman judul="Profil saya" />

<p role="status">{pesan}</p>
{#if galat}<p role="alert">{galat}</p>{/if}

<div class="susun">
	<section class="kartu" aria-labelledby="judul-data">
		<h2 id="judul-data">Data pribadi</h2>
		<div class="foto">
			<Avatar nama={saya.nama} foto={saya.foto} ukuran={96} />
			<div>
				<label class="tombol">
					Unggah foto
					<input type="file" accept="image/jpeg,image/png,image/webp" onchange={pilihFoto} />
				</label>
				{#if saya.foto}
					<button
						type="button"
						onclick={() => jalankan(() => simpanFoto(null), 'Foto profil dihapus')}
					>
						Hapus foto
					</button>
				{/if}
				<p>JPEG, PNG, atau WebP, paling besar 5 MB.</p>
			</div>
		</div>
		<dl>
			<dt>Nama</dt>
			<dd>{saya.nama}</dd>
			<dt>NIP</dt>
			<dd>{saya.nip}</dd>
			<dt>Email</dt>
			<dd>{saya.email}</dd>
			<dt>Peran</dt>
			<dd>
				{#each saya.peran as p (`${p.kode}:${p.unitId}`)}
					<span>{judulPeran(p.kode)}, {p.unitNama}</span>
				{/each}
			</dd>
		</dl>
		<a href={ke('/ganti-password')}>Ganti password</a>
	</section>

	<section class="kartu" id="tampilan" aria-labelledby="judul-tampilan">
		<h2 id="judul-tampilan">Tampilan</h2>
		<p>Disimpan untuk akun Anda.</p>

		<fieldset>
			<legend>Tema</legend>
			{#each TEMA as [nilai, label] (nilai)}
				<label class="centang">
					<input
						type="radio"
						name="tema"
						checked={tema.preferensi.tema === nilai}
						onchange={() => atur({ tema: nilai })}
					/>
					{label}
				</label>
			{/each}
		</fieldset>

		<fieldset>
			<legend>Warna aksen</legend>
			{#each AKSEN as [nilai, label] (nilai)}
				<label class="centang">
					<input
						type="radio"
						name="aksen"
						checked={tema.preferensi.aksen === nilai}
						onchange={() => atur({ aksen: nilai })}
					/>
					<span class="contoh {nilai}" aria-hidden="true"></span>
					{label}
				</label>
			{/each}
		</fieldset>

		<label class="centang">
			<input
				type="checkbox"
				checked={tema.preferensi.padat}
				onchange={(e) => atur({ padat: e.currentTarget.checked })}
			/>
			Tampilan rapat (lebih banyak baris per layar)
		</label>
	</section>
</div>

<style>
	.susun {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(22rem, 100%), 1fr));
		align-items: start;
		gap: 1rem;
		max-width: 64rem;
	}

	h2 {
		margin: 0 0 1rem;
		font-size: 1rem;
	}

	.foto {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 1rem;
		margin-bottom: 1.25rem;
	}

	.foto p {
		margin: 0.5rem 0 0;
		color: var(--teks-redup);
	}

	.foto label {
		position: relative;
		margin-right: 0.5rem;
		cursor: pointer;
		display: inline-flex;
		align-items: center;
		min-height: 2.5rem;
		padding: 0 1rem;
		border: 1px solid var(--garis-kuat);
		border-radius: var(--radius);
	}

	.foto label:has(:focus-visible) {
		outline: 3px solid var(--utama);
		outline-offset: 2px;
	}

	.foto input {
		position: absolute;
		inset: 0;
		opacity: 0;
		cursor: pointer;
	}

	dl {
		display: grid;
		grid-template-columns: max-content minmax(0, 1fr);
		gap: 0.5rem 1.25rem;
	}

	dt {
		color: var(--teks-redup);
	}

	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}

	dd span {
		display: block;
	}

	fieldset {
		display: flex;
		flex-wrap: wrap;
		gap: 0 1.25rem;
	}

	.contoh {
		width: 1rem;
		height: 1rem;
		border-radius: 50%;
	}

	.hijau {
		background: #059669;
	}

	.biru {
		background: #2563eb;
	}

	.ungu {
		background: #7c3aed;
	}

	.jingga {
		background: #d97706;
	}
</style>
