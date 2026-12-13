<script lang="ts">
	import { onMount } from 'svelte';
	import { ambil, api, GalatApi } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { sesi } from '#lib/auth.svelte.ts';
	import Dialog from '#lib/komponen/Dialog.svelte';
	import Formulir from '#lib/komponen/Formulir.svelte';
	import Isian from '#lib/komponen/Isian.svelte';
	import Pohon from '#lib/komponen/Pohon.svelte';
	import { susunPohon, turunan, type Simpul } from '#lib/pohon.ts';
	import { cekWajib } from '#lib/validasi.ts';

	type Unit = components['schemas']['Unit'];
	type Jenis = components['schemas']['JenisUnit'];
	type Pejabat = components['schemas']['Pejabat'] & { kunci: string };

	const JENIS: Record<Jenis, string> = {
		PENGELOLA: 'Pengelola',
		PENGGUNA: 'Pengguna',
		KUASA_PENGGUNA: 'Kuasa pengguna',
		SUB_UNIT: 'Sub unit'
	};

	let daftar = $state.raw<Unit[] | null>(null);
	let galat = $state('');
	let terpilihId = $state('');
	let pohon = $derived(susunPohon(daftar ?? []));
	let terpilih = $derived(daftar?.find((u) => u.id === terpilihId));
	let kelola = $derived(sesi.punya('unit:kelola'));
	let elemenPohon = $state<Pohon<Simpul<Unit>>>();

	/** `id` null untuk unit baru; seluruhnya null bila dialog tertutup. */
	let isian = $state<{
		id: string | null;
		parentId: string | null;
		indukAsal: string | null;
		jenis: Jenis;
		kodeLokasi: string;
		nama: string;
		punyaGudang: boolean;
		aktif: boolean;
		pejabat: Pejabat[];
	} | null>(null);

	// Induk di luar cakupan tidak ada di daftar, jadi tidak ditawarkan untuk diganti.
	let adaInduk = $derived(daftar?.some((u) => u.id === isian?.indukAsal) ?? false);

	const tulis = (u: Unit) => `${u.kodeLokasi} ${u.nama}`;
	const label = (u: Unit) => (u.aktif ? tulis(u) : `${tulis(u)} (nonaktif)`);
	const namaUnit = (id: string | null) => daftar?.find((u) => u.id === id)?.nama ?? '-';

	async function muat() {
		galat = '';
		try {
			daftar = await ambil(api.GET('/api/unit'));
		} catch (sebab) {
			if (!(sebab instanceof GalatApi)) throw sebab;
			galat = sebab.message;
		}
	}

	onMount(muat);

	const pejabatBaru = (isi = { jabatan: '', nama: '', nip: '' }): Pejabat => ({
		...isi,
		kunci: crypto.randomUUID()
	});

	function bukaTambah(induk: Unit) {
		isian = {
			id: null,
			parentId: induk.id,
			indukAsal: induk.id,
			jenis: 'SUB_UNIT',
			kodeLokasi: '',
			nama: '',
			punyaGudang: true,
			aktif: true,
			pejabat: []
		};
	}

	function bukaUbah(u: Unit) {
		isian = { ...u, indukAsal: u.parentId, pejabat: u.pejabat.map(pejabatBaru) };
	}

	const tutup = () => (isian = null);

	function periksa(): Record<string, string | null> {
		const i = isian!;
		return {
			nama: cekWajib(i.nama),
			kodeLokasi: cekWajib(i.kodeLokasi),
			parentId:
				i.id && i.parentId && turunan(daftar ?? [], i.id).has(i.parentId)
					? 'Induk tidak boleh berasal dari turunannya'
					: null,
			...Object.fromEntries(
				i.pejabat.flatMap((p, n) =>
					(['jabatan', 'nama', 'nip'] as const).map((k) => [`pejabat[${n}].${k}`, cekWajib(p[k])])
				)
			)
		};
	}

	async function simpan() {
		const ini = isian!;
		const { id, parentId, indukAsal, jenis, kodeLokasi, nama, punyaGudang, aktif } = ini;
		const isi = {
			jenis,
			kodeLokasi,
			nama,
			punyaGudang,
			pejabat: ini.pejabat.map(({ jabatan, nama, nip }) => ({ jabatan, nama, nip }))
		};
		const hasil = await ambil(
			id
				? api.PATCH('/api/unit/{id}', {
						params: { path: { id } },
						// Unit puncak tidak boleh dikirimi perubahan induk maupun status.
						body: {
							...isi,
							...(indukAsal !== null && { aktif }),
							...(parentId !== indukAsal && { parentId })
						}
					})
				: api.POST('/api/unit', { body: { ...isi, aktif, parentId } })
		);
		// Memindahkan unit bisa mengubah cakupan sesi ini.
		await sesi.muat();
		await muat();
		const induk = daftar?.find((u) => u.id === hasil.parentId);
		if (induk) await elemenPohon?.buka({ ...induk, anak: [] });
		terpilihId = hasil.id;
		if (isian === ini) tutup();
	}
</script>

<svelte:head><title>Unit kerja - SIMDIA</title></svelte:head>

<h1>Unit kerja</h1>

{#if galat}
	<p role="alert">{galat}</p>
	<button type="button" onclick={muat}>Coba lagi</button>
{:else if !daftar}
	<p role="status">Memuat data...</p>
{:else}
	<div class="belah">
		<div>
			<Pohon
				bind:this={elemenPohon}
				judul="Unit kerja"
				simpul={pohon}
				{label}
				terpilih={terpilihId}
				onpilih={(u) => (terpilihId = u.id)}
			/>
		</div>

		<section class="rincian" aria-label="Rincian unit">
			{#if terpilih}
				<h2>{terpilih.nama}</h2>
				<dl>
					<dt>Kode lokasi</dt>
					<dd>{terpilih.kodeLokasi}</dd>
					<dt>Jenis</dt>
					<dd>{JENIS[terpilih.jenis]}</dd>
					<dt>Induk</dt>
					<dd>{namaUnit(terpilih.parentId)}</dd>
					<dt>Gudang</dt>
					<dd>{terpilih.punyaGudang ? 'Punya gudang' : 'Tanpa gudang'}</dd>
					<dt>Status</dt>
					<dd>{terpilih.aktif ? 'Aktif' : 'Nonaktif'}</dd>
					<dt>Pejabat</dt>
					{#each terpilih.pejabat as p, i (i)}
						<dd>{p.jabatan}: {p.nama} (NIP {p.nip})</dd>
					{:else}
						<dd>Belum diisi</dd>
					{/each}
				</dl>
				{#if kelola}
					<div class="tindakan">
						<button type="button" onclick={() => bukaUbah(terpilih!)}>Ubah</button>
						{#if terpilih.aktif}
							<button type="button" onclick={() => bukaTambah(terpilih!)}>Tambah sub unit</button>
						{/if}
					</div>
				{/if}
			{:else}
				<p>Pilih unit untuk melihat rinciannya.</p>
			{/if}
		</section>
	</div>
{/if}

<Dialog judul={isian?.id ? 'Ubah unit' : 'Tambah unit'} terbuka={isian !== null} ontutup={tutup}>
	{#if isian}
		<Formulir {periksa} onkirim={simpan} onbatal={tutup}>
			{#snippet children(errors)}
				{#if isian}
					<Isian label="Nama unit" name="nama" bind:value={isian.nama} galat={errors.nama} />
					<Isian
						label="Kode lokasi"
						name="kodeLokasi"
						bind:value={isian.kodeLokasi}
						galat={errors.kodeLokasi}
					/>
					<Isian label="Jenis" name="jenis" bind:value={isian.jenis} galat={errors.jenis}>
						{#each Object.entries(JENIS) as [nilai, teks] (nilai)}
							<option value={nilai}>{teks}</option>
						{/each}
					</Isian>
					{#if adaInduk}
						<Isian
							label="Induk"
							name="parentId"
							bind:value={() => isian?.parentId ?? '', (id) => isian && (isian.parentId = id)}
							galat={errors.parentId}
						>
							{#each daftar ?? [] as u (u.id)}
								{#if u.aktif || u.id === isian.indukAsal}
									<option value={u.id}>{tulis(u)}</option>
								{/if}
							{/each}
						</Isian>
					{/if}
					<label class="centang">
						<input type="checkbox" bind:checked={isian.punyaGudang} />
						Punya gudang
					</label>
					{#if isian.id && isian.indukAsal !== null}
						<label class="centang">
							<input type="checkbox" bind:checked={isian.aktif} />
							Aktif
						</label>
					{/if}

					<h3>Pejabat penanda tangan</h3>
					{#each isian.pejabat as p, i (p.kunci)}
						<fieldset>
							<legend>Pejabat {i + 1}</legend>
							<Isian
								label="Jabatan"
								name="jabatan-{p.kunci}"
								bind:value={p.jabatan}
								galat={errors[`pejabat[${i}].jabatan`]}
							/>
							<Isian
								label="Nama pejabat"
								name="pejabat-{p.kunci}"
								bind:value={p.nama}
								galat={errors[`pejabat[${i}].nama`]}
							/>
							<Isian
								label="NIP"
								name="nip-{p.kunci}"
								inputmode="numeric"
								bind:value={p.nip}
								galat={errors[`pejabat[${i}].nip`]}
							/>
							<button type="button" onclick={() => isian?.pejabat.splice(i, 1)}>
								Hapus pejabat {i + 1}
							</button>
						</fieldset>
					{/each}
					<button type="button" onclick={() => isian?.pejabat.push(pejabatBaru())}>
						Tambah pejabat
					</button>
				{/if}
			{/snippet}
		</Formulir>
	{/if}
</Dialog>

<style>
	[role='alert'] {
		color: #a4000f;
	}

	h3 {
		margin: 1rem 0 0.5rem;
		font-size: 1rem;
	}

	fieldset {
		margin: 0 0 0.75rem;
		border: 1px solid #c4c4c4;
	}
</style>
