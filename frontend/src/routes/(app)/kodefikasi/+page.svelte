<script lang="ts">
	import { onMount } from 'svelte';
	import { ambil, api, GalatApi } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { sesi } from '#lib/auth.svelte.ts';
	import Dialog from '#lib/komponen/Dialog.svelte';
	import Formulir from '#lib/komponen/Formulir.svelte';
	import Isian from '#lib/komponen/Isian.svelte';
	import Pohon from '#lib/komponen/Pohon.svelte';
	import { cekWajib } from '#lib/validasi.ts';

	type KodeBarang = components['schemas']['KodeBarang'];

	let akar = $state.raw<KodeBarang[] | null>(null);
	let galat = $state('');
	let terpilih = $state.raw<KodeBarang>();
	let elemenPohon = $state<Pohon<KodeBarang>>();
	let kelola = $derived(sesi.punya('kodefikasi:kelola'));

	/** `id` null untuk simpul baru; seluruhnya null bila dialog tertutup. */
	let isian = $state<{
		id: string | null;
		induk: KodeBarang | null;
		kode: string;
		nama: string;
		aktif: boolean;
	} | null>(null);

	const label = (k: KodeBarang) => `${k.kode} ${k.nama}${k.aktif ? '' : ' (nonaktif)'}`;

	const anak = (induk?: KodeBarang) =>
		ambil(api.GET('/api/kode-barang', { params: { query: { parentId: induk?.id } } }));

	async function muat() {
		galat = '';
		try {
			akar = await anak();
		} catch (sebab) {
			if (!(sebab instanceof GalatApi)) throw sebab;
			galat = sebab.message;
		}
	}

	onMount(muat);

	const bukaTambah = (induk: KodeBarang | null) =>
		(isian = { id: null, induk, kode: induk ? `${induk.kode}.` : '', nama: '', aktif: true });

	const bukaUbah = ({ id, kode, nama, aktif }: KodeBarang) =>
		(isian = { id, induk: null, kode, nama, aktif });

	const tutup = () => (isian = null);

	async function simpan() {
		const ini = isian!;
		const { id, induk, kode, nama, aktif } = ini;
		const hasil = await ambil(
			id
				? api.PATCH('/api/kode-barang/{id}', {
						params: { path: { id } },
						body: { kode, nama, aktif }
					})
				: api.POST('/api/kode-barang', { body: { parentId: induk?.id ?? null, kode, nama } })
		);
		await muat();
		await elemenPohon?.muatUlang();
		if (induk) await elemenPohon?.buka(induk);
		terpilih = hasil;
		if (isian === ini) tutup();
	}
</script>

<svelte:head><title>Kodefikasi - SIMDIA</title></svelte:head>

<h1>Kodefikasi barang</h1>

{#if kelola}
	<p><button type="button" onclick={() => bukaTambah(null)}>Tambah simpul akar</button></p>
{/if}

{#if galat}
	<p role="alert">{galat}</p>
	<button type="button" onclick={muat}>Coba lagi</button>
{:else if !akar}
	<p role="status">Memuat data...</p>
{:else}
	<div class="belah">
		<div>
			<Pohon
				bind:this={elemenPohon}
				judul="Kodefikasi barang"
				simpul={akar}
				{label}
				muatAnak={anak}
				terpilih={terpilih?.id}
				onpilih={(k) => (terpilih = k)}
			/>
		</div>

		<section class="rincian" aria-label="Rincian kode barang">
			{#if terpilih}
				<h2>{terpilih.nama}</h2>
				<dl>
					<dt>Kode</dt>
					<dd>{terpilih.kode}</dd>
					<dt>Tingkat</dt>
					<dd>{terpilih.level}</dd>
					<dt>Status</dt>
					<dd>{terpilih.aktif ? 'Aktif' : 'Nonaktif'}</dd>
				</dl>
				{#if kelola}
					<div class="tindakan">
						<button type="button" onclick={() => bukaUbah(terpilih!)}>Ubah</button>
						{#if terpilih.level < 7 && terpilih.aktif}
							<button type="button" onclick={() => bukaTambah(terpilih!)}>Tambah turunan</button>
						{/if}
					</div>
				{/if}
			{:else}
				<p>Pilih kode untuk melihat rinciannya.</p>
			{/if}
		</section>
	</div>
{/if}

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
	[role='alert'] {
		color: #a4000f;
	}
</style>
