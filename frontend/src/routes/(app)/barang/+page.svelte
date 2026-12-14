<script lang="ts">
	import { identitas } from '#lib/identitas.svelte.ts';
	import { ke } from '#lib/alamat.ts';
	import { onMount } from 'svelte';
	import { ambil, api, GalatApi } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { sesi } from '#lib/auth.svelte.ts';
	import { Daftar, semuaBaris } from '#lib/daftar.svelte.ts';
	import Dialog from '#lib/komponen/Dialog.svelte';
	import Formulir from '#lib/komponen/Formulir.svelte';
	import Isian from '#lib/komponen/Isian.svelte';
	import PilihKode from '#lib/komponen/PilihKode.svelte';
	import KepalaHalaman from '#lib/komponen/KepalaHalaman.svelte';
	import Tabel, { type Kolom } from '#lib/komponen/Tabel.svelte';
	import { cekFaktor, cekWajib, tulisFaktor, tulisKonversi } from '#lib/validasi.ts';

	type Barang = components['schemas']['Barang'];
	type KodeBarang = components['schemas']['KodeBarang'];
	type Satuan = components['schemas']['Satuan'] & { kunci: string };

	const daftar = new Daftar<Barang>(() =>
		semuaBaris((query) => ambil(api.GET('/api/barang', { params: { query } })))
	);
	// Tambah dan ubah barang butuh `barang:kelola`; memilih kodenya butuh `kodefikasi:baca`.
	let kelola = $derived(sesi.punya('barang:kelola'));
	let bolehTambah = $derived(kelola && sesi.punya('kodefikasi:baca'));

	/** `id` null untuk barang baru; seluruhnya null bila dialog tertutup. */
	let isian = $state<{
		id: string | null;
		kode: KodeBarang | null;
		kodeLama: string;
		nama: string;
		satuanDasar: string;
		satuan: Satuan[];
	} | null>(null);

	let master = $state.raw<components['schemas']['SatuanBarang'][]>([]);
	let galatMaster = $state('');

	/** Satuan aktif, ditambah yang sudah melekat pada isian walau nonaktif. */
	let namaSatuan = $derived([
		...new Set(
			[
				...master.filter((s) => s.aktif).map((s) => s.nama),
				isian?.satuanDasar ?? '',
				...(isian?.satuan.map((s) => s.satuan) ?? [])
			].filter(Boolean)
		)
	].sort((a, b) => a.localeCompare(b, 'id')));

	async function muatSatuan() {
		galatMaster = '';
		try {
			master = await ambil(api.GET('/api/satuan'));
		} catch (sebab) {
			if (!(sebab instanceof GalatApi)) throw sebab;
			galatMaster = `Daftar satuan gagal dimuat: ${sebab.message}`;
		}
	}

	const kolom: Kolom<Barang>[] = [
		{ judul: 'Kode', isi: (b) => b.kode },
		{ judul: 'NUSP', isi: (b) => b.nusp },
		{ judul: 'Nama', isi: (b) => b.nama },
		{ judul: 'Satuan dasar', saring: 'pilihan', isi: (b) => b.satuanDasar },
		{
			judul: 'Konversi',
			butir: (b) => b.satuan.map((s) => tulisKonversi(s, b.satuanDasar)),
			isi: (b) => b.satuan.map((s) => tulisKonversi(s, b.satuanDasar)).join('; ') || '-'
		}
	];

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
			kode: null,
			kodeLama: '',
			nama: '',
			satuanDasar: '',
			satuan: []
		};
		muatSatuan();
	}

	function bukaUbah(b: Barang) {
		isian = {
			id: b.id,
			kode: null,
			kodeLama: b.kode,
			nama: b.nama,
			satuanDasar: b.satuanDasar,
			satuan: b.satuan.map((s) => satuanBaru(s.satuan, tulisFaktor(s.faktor)))
		};
		muatSatuan();
	}

	const tutup = () => (isian = null);

	/** Isian memakai koma atau titik desimal; API memakai titik. */
	const titik = (faktor: string) => faktor.trim().replace(',', '.');

	function periksa(): Record<string, string | null> {
		const i = isian!;
		return {
			kodeBarangId: i.id || i.kode ? null : 'Pilih kode barang',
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

<svelte:head><title>Barang - {identitas.nama}</title></svelte:head>

<KepalaHalaman judul="Barang persediaan">
	{#snippet aksi()}
		<a class="tombol" href={ke('/data')}>Ekspor &amp; impor</a>
		{#if bolehTambah}
			<button type="button" class="utama" onclick={bukaTambah}>Tambah barang</button>
		{/if}
	{/snippet}
</KepalaHalaman>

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
	labelCari="Cari kode, NUSP, atau nama"
	{kolom}
	data={daftar.data}
	memuat={daftar.memuat}
	galat={daftar.galat}
	onulang={() => daftar.muat()}
	kosong="Tidak ada barang yang cocok"
	aksi={kelola ? ubah : undefined}
/>

{#snippet pilihanSatuan()}
	<option value="">Pilih satuan</option>
	{#each namaSatuan as nama (nama)}<option value={nama}>{nama}</option>{/each}
{/snippet}

<Dialog judul={isian?.id ? 'Ubah barang' : 'Tambah barang'} terbuka={isian !== null} ontutup={tutup}>
	{#if isian}
		<Formulir {periksa} onkirim={simpan} onbatal={tutup}>
			{#snippet children(errors)}
				{#if isian}
					{#if isian.id}
						<p>Kode barang: {isian.kodeLama}</p>
					{:else}
						<PilihKode bind:terpilih={isian.kode} galat={errors.kodeBarangId} />
					{/if}
					<Isian label="Nama barang" name="nama" bind:value={isian.nama} galat={errors.nama} />
					{#if galatMaster}
						<p role="alert">{galatMaster}</p>
						<button type="button" onclick={muatSatuan}>Coba lagi</button>
					{/if}
					<Isian
						label="Satuan dasar"
						name="satuanDasar"
						petunjuk="Satuan terkecil yang dicatat stoknya, dipilih dari master satuan"
						bind:value={isian.satuanDasar}
						galat={errors.satuanDasar}
					>
						{@render pilihanSatuan()}
					</Isian>

					{#each isian.satuan as s, i (s.kunci)}
						<div class="satuan">
							<Isian
								label="Satuan {i + 1}"
								name="satuan-{s.kunci}"
								bind:value={s.satuan}
								galat={errors[`satuan[${i}].satuan`]}
							>
								{@render pilihanSatuan()}
							</Isian>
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
	[role='alert'] {
		color: var(--bahaya);
	}

	.satuan {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		gap: 0 0.75rem;
		margin-bottom: 0.75rem;
		border-bottom: 1px solid var(--garis);
	}

	.satuan :global(.isian) {
		flex: 1 1 10rem;
	}

	.satuan button {
		margin-bottom: 0.75rem;
	}
</style>
