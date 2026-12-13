<script lang="ts">
	import { onMount } from 'svelte';
	import { ambil, api, GalatApi } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { sesi } from '#lib/auth.svelte.ts';
	import { Daftar } from '#lib/daftar.svelte.ts';
	import Dialog from '#lib/komponen/Dialog.svelte';
	import Formulir from '#lib/komponen/Formulir.svelte';
	import Isian from '#lib/komponen/Isian.svelte';
	import Pohon from '#lib/komponen/Pohon.svelte';
	import Tabel, { type Kolom } from '#lib/komponen/Tabel.svelte';
	import { cekFaktor, cekWajib, tulisFaktor, tulisKonversi } from '#lib/validasi.ts';

	type Barang = components['schemas']['Barang'];
	type KodeBarang = components['schemas']['KodeBarang'];
	type Satuan = components['schemas']['Satuan'] & { kunci: string };

	let cari = $state('');
	let kataDicari = '';
	const daftar = new Daftar<Barang>((halaman) =>
		ambil(api.GET('/api/barang', { params: { query: { halaman, cari: kataDicari } } }))
	);
	// Tambah dan ubah barang butuh `barang:kelola`; memilih kodenya butuh `kodefikasi:baca`.
	let kelola = $derived(sesi.punya('barang:kelola'));
	let bolehTambah = $derived(kelola && sesi.punya('kodefikasi:baca'));

	/** `id` null untuk barang baru; seluruhnya null bila dialog tertutup. */
	let isian = $state<{
		id: string | null;
		/** Simpul yang disorot di pohon; hanya tingkat 7 yang menjadi `kode`. */
		simpulId: string;
		kode: KodeBarang | null;
		kodeLama: string;
		nama: string;
		satuanDasar: string;
		satuan: Satuan[];
	} | null>(null);

	/** Anak simpul 1.1.7 (Persediaan); null selama belum dimuat. */
	let cabang = $state.raw<KodeBarang[] | null>(null);
	let galatCabang = $state('');

	const kolom: Kolom<Barang>[] = [
		{ judul: 'Kode', isi: (b) => b.kode },
		{ judul: 'NUSP', isi: (b) => b.nusp },
		{ judul: 'Nama', isi: (b) => b.nama },
		{ judul: 'Satuan dasar', isi: (b) => b.satuanDasar },
		{
			judul: 'Konversi',
			isi: (b) => b.satuan.map((s) => tulisKonversi(s, b.satuanDasar)).join('; ') || '-'
		}
	];

	const anak = (induk?: KodeBarang) =>
		ambil(api.GET('/api/kode-barang', { params: { query: { parentId: induk?.id } } }));

	const labelKode = (k: KodeBarang) => `${k.kode} ${k.nama}${k.aktif ? '' : ' (nonaktif)'}`;

	async function muatCabang() {
		cabang = null;
		galatCabang = '';
		try {
			let simpul = await anak();
			for (const kode of ['1', '1.1', '1.1.7']) {
				const induk = simpul.find((k) => k.kode === kode && k.aktif);
				simpul = induk ? await anak(induk) : [];
			}
			cabang = simpul;
		} catch (sebab) {
			if (!(sebab instanceof GalatApi)) throw sebab;
			galatCabang = `Kodefikasi gagal dimuat: ${sebab.message}`;
		}
	}

	onMount(() => {
		daftar.muat();
	});

	const satuanBaru = (satuan = '', faktor = ''): Satuan => ({
		kunci: crypto.randomUUID(),
		satuan,
		faktor
	});

	function bukaTambah() {
		isian = {
			id: null,
			simpulId: '',
			kode: null,
			kodeLama: '',
			nama: '',
			satuanDasar: '',
			satuan: []
		};
		muatCabang();
	}

	function bukaUbah(b: Barang) {
		isian = {
			id: b.id,
			simpulId: '',
			kode: null,
			kodeLama: b.kode,
			nama: b.nama,
			satuanDasar: b.satuanDasar,
			satuan: b.satuan.map((s) => satuanBaru(s.satuan, tulisFaktor(s.faktor)))
		};
	}

	const tutup = () => (isian = null);

	function pilihKode(k: KodeBarang) {
		isian!.simpulId = k.id;
		isian!.kode = k.level === 7 && k.aktif ? k : null;
	}

	/** Isian memakai koma atau titik desimal; API memakai titik. */
	const titik = (faktor: string) => faktor.trim().replace(',', '.');

	function periksa(): Record<string, string | null> {
		const i = isian!;
		return {
			kodeBarangId: i.id || i.kode ? null : 'Pilih kode barang tingkat 7',
			nama: cekWajib(i.nama),
			satuanDasar: cekWajib(i.satuanDasar),
			...Object.fromEntries(
				i.satuan.flatMap((s, n) => [
					[`satuan[${n}].satuan`, cekWajib(s.satuan)],
					[`satuan[${n}].faktor`, cekFaktor(titik(s.faktor))]
				])
			)
		};
	}

	async function simpan() {
		const ini = isian!;
		const { id, kode, nama, satuanDasar } = ini;
		const satuan = ini.satuan.map((s) => ({ satuan: s.satuan, faktor: titik(s.faktor) }));
		await ambil(
			id
				? api.PATCH('/api/barang/{id}', {
						params: { path: { id } },
						body: { nama, satuanDasar, satuan }
					})
				: api.POST('/api/barang', {
						body: { kodeBarangId: kode!.id, nama, satuanDasar, satuan }
					})
		);
		await daftar.muat();
		if (isian === ini) tutup();
	}
</script>

<svelte:head><title>Barang - SIMDIA</title></svelte:head>

<h1>Barang persediaan</h1>

<form
	class="cari"
	role="search"
	onsubmit={(event) => {
		event.preventDefault();
		kataDicari = cari.trim();
		daftar.muat(1);
	}}
>
	<Isian label="Cari kode, NUSP, atau nama" name="cari" opsional bind:value={cari} />
	<button type="submit">Cari</button>
</form>

{#if bolehTambah}
	<p><button type="button" onclick={bukaTambah}>Tambah barang</button></p>
{/if}

{#if kelola && daftar.data?.some((b) => !b.bolehUbah)}
	<p>Barang yang sudah bertransaksi hanya bisa diubah pengelola barang di unit puncak.</p>
{/if}

{#snippet ubah(b: Barang)}
	{#if b.bolehUbah}
		<button type="button" aria-label="Ubah {b.nama}" onclick={() => bukaUbah(b)}>Ubah</button>
	{/if}
{/snippet}

<Tabel
	judul="Daftar barang"
	{kolom}
	data={daftar.data}
	total={daftar.total}
	halaman={daftar.halaman}
	onhalaman={(halaman) => daftar.muat(halaman)}
	memuat={daftar.memuat}
	galat={daftar.galat}
	onulang={() => daftar.muat()}
	kosong="Tidak ada barang yang cocok"
	aksi={kelola ? ubah : undefined}
/>

<Dialog judul={isian?.id ? 'Ubah barang' : 'Tambah barang'} terbuka={isian !== null} ontutup={tutup}>
	{#if isian}
		<Formulir {periksa} onkirim={simpan} onbatal={tutup}>
			{#snippet children(errors)}
				{#if isian}
					{#if isian.id}
						<p>Kode barang: {isian.kodeLama}</p>
					{:else}
						<fieldset>
							<legend>Kode barang (di bawah 1.1.7)</legend>
							{#if galatCabang}
								<p role="alert">{galatCabang}</p>
								<button type="button" onclick={muatCabang}>Coba lagi</button>
							{:else if !cabang}
								<p role="status">Memuat kodefikasi...</p>
							{:else if !cabang.length}
								<p>
									Tidak ada kode yang bisa dipilih: cabang 1.1.7 Persediaan belum ada atau
									nonaktif, atau belum punya turunan. Hubungi administrator kodefikasi.
								</p>
							{:else}
								<div class="gulung">
									<Pohon
										judul="Pilih kode barang"
										simpul={cabang}
										label={labelKode}
										muatAnak={anak}
										terpilih={isian.simpulId}
										onpilih={pilihKode}
										keterangan="kode-dipilih"
									/>
								</div>
							{/if}
							<p id="kode-dipilih">
								{isian.kode
									? `Dipilih: ${labelKode(isian.kode)}`
									: 'Belum dipilih. Buka cabang lalu pilih tingkat 7.'}
							</p>
							<p class="galat" role="alert">{errors.kodeBarangId}</p>
						</fieldset>
					{/if}
					<Isian label="Nama barang" name="nama" bind:value={isian.nama} galat={errors.nama} />
					<Isian
						label="Satuan dasar"
						name="satuanDasar"
						petunjuk="Satuan terkecil yang dicatat stoknya"
						bind:value={isian.satuanDasar}
						galat={errors.satuanDasar}
					/>

					{#each isian.satuan as s, i (s.kunci)}
						<div class="satuan">
							<Isian
								label="Satuan {i + 1}"
								name="satuan-{s.kunci}"
								bind:value={s.satuan}
								galat={errors[`satuan[${i}].satuan`]}
							/>
							<Isian
								label="Isi satuan {i + 1}"
								name="faktor-{s.kunci}"
								inputmode="decimal"
								petunjuk="Dalam {isian.satuanDasar || 'satuan dasar'}"
								bind:value={s.faktor}
								galat={errors[`satuan[${i}].faktor`]}
							/>
							<button type="button" onclick={() => isian?.satuan.splice(i, 1)}>
								Hapus satuan {i + 1}
							</button>
						</div>
					{/each}
					<button type="button" onclick={() => isian?.satuan.push(satuanBaru())}>
						Tambah satuan
					</button>
				{/if}
			{/snippet}
		</Formulir>
	{/if}
</Dialog>

<style>
	.cari {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: 0.5rem;
		max-width: 32rem;
	}

	.cari :global(.isian) {
		flex: 1 1 14rem;
		margin: 0;
	}

	fieldset {
		min-width: 0;
		margin: 0 0 1rem;
		border: 1px solid #c4c4c4;
	}

	/* Cabang yang panjang digulung di dalam dialog, isian lain tetap terjangkau. */
	.gulung {
		max-height: 18rem;
		overflow-y: auto;
	}

	[role='alert'] {
		color: #a4000f;
	}

	.satuan {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		gap: 0 0.75rem;
		margin-bottom: 0.75rem;
		border-bottom: 1px solid #c4c4c4;
	}

	.satuan :global(.isian) {
		flex: 1 1 10rem;
	}

	.satuan button {
		margin-bottom: 0.75rem;
	}
</style>
