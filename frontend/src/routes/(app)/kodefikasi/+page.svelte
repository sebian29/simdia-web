<script lang="ts">
	import { identitas } from '#lib/identitas.svelte.ts';
	import { onMount } from 'svelte';
	import { ambil, api, GalatApi } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { sesi } from '#lib/auth.svelte.ts';
	import Dialog from '#lib/komponen/Dialog.svelte';
	import Formulir from '#lib/komponen/Formulir.svelte';
	import Isian from '#lib/komponen/Isian.svelte';
	import Tabel, { type Kolom } from '#lib/komponen/Tabel.svelte';
	import { cekWajib } from '#lib/validasi.ts';
	import KepalaHalaman from '#lib/komponen/KepalaHalaman.svelte';

	type KodeBarang = components['schemas']['KodeBarang'];

	/** Cabang yang dibuka lebih dulu: di sanalah seluruh barang persediaan berada. */
	const AWAL = '1.1.7';

	/** Simpul dari akar sampai yang sedang dibuka; kosong berarti tingkat akar. */
	let jalur = $state.raw<KodeBarang[]>([]);
	let anakKini = $state.raw<KodeBarang[] | null>(null);
	let galat = $state('');
	let pesan = $state('');
	let cari = $state('');
	/** Hasil pencarian di semua tingkat; null bila tidak sedang mencari. */
	let hasil = $state.raw<KodeBarang[] | null>(null);
	let induk = $derived(jalur.at(-1));
	let kelola = $derived(sesi.punya('kodefikasi:kelola'));
	let urutan = 0;

	/** `id` null untuk simpul baru; seluruhnya null bila dialog tertutup. */
	let isian = $state<{
		id: string | null;
		induk: KodeBarang | null;
		kode: string;
		nama: string;
		aktif: boolean;
	} | null>(null);

	const ambilKode = (query: { parentId?: string; cari?: string }) =>
		ambil(api.GET('/api/kode-barang', { params: { query } }));

	/** Hanya jawaban permintaan terakhir yang dipakai. */
	async function muat(kerja: (masihBerlaku: () => boolean) => Promise<void>) {
		const nomor = ++urutan;
		galat = '';
		try {
			await kerja(() => nomor === urutan);
		} catch (sebab) {
			if (!(sebab instanceof GalatApi)) throw sebab;
			if (nomor === urutan) galat = `Kodefikasi gagal dimuat: ${sebab.message}`;
		}
	}

	/**
	 * Membuka simpul `kode` dengan menelusuri awalannya dari akar. `lewatiTunggal`
	 * meneruskan penelusuran selama tingkat itu hanya berisi satu cabang.
	 */
	const buka = (kode: string, lewatiTunggal = false) =>
		muat(async (berlaku) => {
			anakKini = null;
			const lewat: KodeBarang[] = [];
			let anak = await ambilKode({});
			for (;;) {
				const ikut = anak.find((k) => kode === k.kode || kode.startsWith(`${k.kode}.`));
				if (!ikut?.punyaAnak && ikut?.kode !== kode) break;
				lewat.push(ikut);
				anak = await ambilKode({ parentId: ikut.id });
				if (ikut.kode === kode) break;
			}
			while (lewatiTunggal && anak.length === 1 && anak[0].punyaAnak) {
				lewat.push(anak[0]);
				anak = await ambilKode({ parentId: anak[0].id });
			}
			if (!berlaku()) return;
			jalur = lewat;
			anakKini = anak;
		});

	onMount(() => {
		buka(AWAL, true);
	});

	$effect(() => {
		const kata = cari.trim();
		if (!kata) {
			hasil = null;
			return;
		}
		// Jeda singkat supaya tidak meminta tiap ketikan.
		const tunda = setTimeout(
			() =>
				muat(async (berlaku) => {
					const temuan = await ambilKode({ cari: kata });
					if (berlaku()) hasil = temuan;
				}),
			200
		);
		return () => clearTimeout(tunda);
	});

	/** Simpul yang punya turunan dibuka; yang tidak, ditampilkan di antara saudaranya. */
	function pergi(k: KodeBarang) {
		cari = '';
		hasil = null;
		buka(k.punyaAnak ? k.kode : k.kode.split('.').slice(0, -1).join('.'));
	}

	let kolom = $derived<Kolom<KodeBarang>[]>([
		{ judul: 'Kode', isi: (k) => k.kode },
		{
			judul: 'Nama',
			isi: (k) => k.nama,
			// Saat mencari, nama daun membawa ke tempatnya di antara saudaranya.
			klik: (k) => (k.punyaAnak || hasil ? () => pergi(k) : undefined)
		},
		{ judul: 'Tingkat', saring: 'pilihan', isi: (k) => String(k.level) },
		{
			judul: 'Status',
			saring: 'pilihan',
			isi: (k) => (k.aktif ? 'Aktif' : 'Nonaktif'),
			nada: (k) => (k.aktif ? 'baik' : 'netral')
		}
	]);

	const bukaTambah = (indukBaru: KodeBarang | null) =>
		(isian = {
			id: null,
			induk: indukBaru,
			kode: indukBaru ? `${indukBaru.kode}.` : '',
			nama: '',
			aktif: true
		});

	const bukaUbah = ({ id, kode, nama, aktif }: KodeBarang) =>
		(isian = { id, induk: null, kode, nama, aktif });

	const tutup = () => (isian = null);

	async function simpan() {
		const ini = isian!;
		const { id, induk: indukBaru, kode, nama, aktif } = ini;
		const baru = await ambil(
			id
				? api.PATCH('/api/kode-barang/{id}', {
						params: { path: { id } },
						body: { kode, nama, aktif }
					})
				: api.POST('/api/kode-barang', {
						body: { parentId: indukBaru?.id ?? null, kode, nama }
					})
		);
		pesan = `${baru.kode} ${baru.nama} disimpan`;
		cari = '';
		// Simpul baru terlihat di daftar induknya; simpul yang diubah tetap di daftar yang sama.
		const tampil = indukBaru?.kode ?? (id === induk?.id ? baru.kode : (induk?.kode ?? ''));
		await buka(tampil);
		if (isian === ini) tutup();
	}
</script>

<svelte:head><title>Kodefikasi - {identitas.nama}</title></svelte:head>

<KepalaHalaman judul="Kodefikasi barang" uraian="Kode barang menurut Permendagri 108/2016.">
	{#snippet aksi()}
		{#if kelola}
			{#if induk}
				<button type="button" onclick={() => bukaUbah(induk!)}>Ubah {induk.kode}</button>
				{#if induk.level < 7 && induk.aktif}
					<button type="button" class="utama" onclick={() => bukaTambah(induk!)}>
						Tambah turunan
					</button>
				{/if}
			{:else}
				<button type="button" class="utama" onclick={() => bukaTambah(null)}>
					Tambah simpul akar
				</button>
			{/if}
		{/if}
	{/snippet}
</KepalaHalaman>

<input
	type="search"
	class="cari-semua"
	aria-label="Cari kode atau nama di semua tingkat"
	placeholder="Cari kode atau nama di semua tingkat"
	bind:value={cari}
/>

<p role="status">{pesan}</p>

{#if !cari.trim()}
	<nav class="jalur" aria-label="Jalur kode">
		<ol>
			<li>
				<button type="button" aria-current={induk ? undefined : 'location'} onclick={() => buka('')}>
					Semua akun
				</button>
			</li>
			{#each jalur as k (k.id)}
				<li>
					<button
						type="button"
						aria-current={k === induk ? 'location' : undefined}
						onclick={() => buka(k.kode)}
					>
						<span class="kode">{k.kode}</span>
						{k.nama}
					</button>
				</li>
			{/each}
		</ol>
	</nav>
{:else if hasil}
	<p>
		{hasil.length === 100 ? '100 hasil pertama' : `${hasil.length} hasil`} untuk "{cari.trim()}"
	</p>
{/if}

{#snippet tindakan(k: KodeBarang)}
	{#if k.punyaAnak}
		<button type="button" aria-label="Buka {k.kode} {k.nama}" onclick={() => pergi(k)}>Buka</button>
	{/if}
	{#if kelola}
		<button type="button" aria-label="Ubah {k.kode} {k.nama}" onclick={() => bukaUbah(k)}>
			Ubah
		</button>
		{#if !k.punyaAnak && k.level < 7 && k.aktif}
			<button
				type="button"
				aria-label="Tambah turunan {k.kode} {k.nama}"
				onclick={() => bukaTambah(k)}
			>
				Tambah turunan
			</button>
		{/if}
	{/if}
{/snippet}

<Tabel
	judul="Daftar kode barang"
	tanpaCari
	{kolom}
	data={cari.trim() ? hasil : anakKini}
	memuat={!galat && (cari.trim() ? !hasil : !anakKini)}
	{galat}
	onulang={() => buka(induk?.kode ?? AWAL, !induk)}
	kosong={cari.trim() ? 'Tidak ada kode yang cocok' : 'Belum ada turunan di tingkat ini'}
	aksi={tindakan}
/>

<Dialog
	judul={isian?.id ? 'Ubah kode barang' : 'Tambah kode barang'}
	terbuka={isian !== null}
	ontutup={tutup}
>
	{#if isian}
		<Formulir
			periksa={() => ({
				kode: cekWajib(isian?.kode ?? ''),
				nama: cekWajib(isian?.nama ?? '')
			})}
			onkirim={simpan}
			onbatal={tutup}
		>
			{#snippet children(errors)}
				{#if isian}
					<Isian
						label="Kode"
						name="kode"
						petunjuk="Kode lengkap, misalnya 1.1.7.01"
						bind:value={isian.kode}
						galat={errors.kode ?? errors.parentId}
					/>
					<Isian label="Nama" name="nama" bind:value={isian.nama} galat={errors.nama} />
					{#if isian.id}
						<label class="centang">
							<input type="checkbox" bind:checked={isian.aktif} />
							Aktif
						</label>
					{/if}
				{/if}
			{/snippet}
		</Formulir>
	{/if}
</Dialog>

<style>
	.cari-semua {
		width: 100%;
		max-width: 32rem;
		margin-bottom: 0.75rem;
	}

	p:empty {
		margin: 0;
	}

	.jalur ol {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.25rem;
		margin: 0 0 1rem;
		padding: 0;
		list-style: none;
	}

	.jalur li {
		display: flex;
		align-items: center;
		gap: 0.25rem;
		min-width: 0;
	}

	.jalur li + li::before {
		content: '/';
		color: var(--teks-redup);
	}

	.jalur button {
		padding: 0 0.5rem;
		text-align: left;
		background: transparent;
		border-color: transparent;
	}

	.jalur button[aria-current] {
		font-weight: 600;
		background: var(--utama-latar);
	}

	.kode {
		font-size: 0.75rem;
		color: var(--teks-redup);
		font-variant-numeric: tabular-nums;
	}
</style>
