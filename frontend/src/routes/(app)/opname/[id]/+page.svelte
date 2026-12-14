<script lang="ts">
	import { identitas } from '#lib/identitas.svelte.ts';
	import { ke } from '#lib/alamat.ts';
	import { page } from '$app/state';
	import { angkaAmbigu, dariSen, keDesimal, keSen, rupiah, tulisJumlah } from '#lib/angka.ts';
	import { ambil, api, GalatApi } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { sesi } from '#lib/auth.svelte.ts';
	import { semuaBaris } from '#lib/daftar.svelte.ts';
	import Dialog from '#lib/komponen/Dialog.svelte';
	import Formulir from '#lib/komponen/Formulir.svelte';
	import Isian from '#lib/komponen/Isian.svelte';
	import KepalaHalaman from '#lib/komponen/KepalaHalaman.svelte';
	import MenuEkspor from '#lib/komponen/MenuEkspor.svelte';
	import Paginasi from '#lib/komponen/Paginasi.svelte';
	import { NAMA_SEMESTER, NAMA_STATUS_OPNAME, tanggalPendek } from '#lib/periode.ts';
	import { namaUnit } from '#lib/unit.ts';
	import { potong } from '#lib/tabel.ts';
	import { cekWajib } from '#lib/validasi.ts';

	type Skema = components['schemas'];
	type Opname = Skema['Opname'];
	type OpnameItem = Skema['OpnameItem'];

	let opname = $state.raw<Opname | null>(null);
	let unit = $state.raw<(id: string) => string>((id) => id);
	let galat = $state('');
	/** Teks isian fisik per barang. */
	let fisik = $state<Record<string, string>>({});
	let tersimpan = $state('');
	/** Penyaluran asal yang dipilih untuk kelebihan, per barang. */
	let asal = $state<Record<string, string>>({});
	let penyaluran = $state.raw<Skema['Transaksi'][]>([]);
	/** null bila dialog pengesahan tertutup. */
	let nomorBa = $state<string | null>(null);
	/** null bila dialog pembatalan tertutup. */
	let alasan = $state<string | null>(null);

	let judul = $derived(
		opname ? `Stock opname ${NAMA_SEMESTER[opname.semester]} ${opname.tahun}` : 'Stock opname'
	);
	let bisaIsi = $derived(opname?.status === 'DRAF' && sesi.punya('opname:kelola'));

	function pakai(baru: Opname) {
		opname = baru;
		fisik = Object.fromEntries(
			baru.item.map((i) => [i.barangId, i.qtyFisik === null ? '' : tulisJumlah(i.qtyFisik)])
		);
		asal = Object.fromEntries(baru.item.map((i) => [i.barangId, i.asalItemId ?? '']));
	}

	const ambilPenyaluran = async () => {
		if (!sesi.punya('transaksi:baca')) return [];
		const semua = await semuaBaris((query) =>
			ambil(api.GET('/api/transaksi', { params: { query } }))
		);
		return semua.filter((t) => t.status === 'AKTIF' && t.jenis === 'PENYALURAN');
	};

	async function muat(id: string) {
		galat = '';
		try {
			const [hasil, nama, keluar] = await Promise.all([
				ambil(api.GET('/api/opname/{id}', { params: { path: { id } } })),
				namaUnit(sesi.punya('unit:baca')),
				ambilPenyaluran()
			]);
			if (id !== page.params.id) return;
			unit = nama;
			penyaluran = keluar;
			pakai(hasil);
		} catch (sebab) {
			if (!(sebab instanceof GalatApi)) throw sebab;
			galat = sebab.message;
		}
	}

	$effect(() => {
		opname = null;
		tersimpan = '';
		muat(page.params.id!);
	});

	/** Desimal API dari isian; null bila kosong, undefined bila bukan angka yang sah. */
	function terbaca(isian: string): string | null | undefined {
		if (!isian.trim()) return null;
		const desimal = angkaAmbigu(isian) ? null : keDesimal(isian);
		return desimal === null || desimal.startsWith('-') ? undefined : desimal;
	}

	function berlebih(i: OpnameItem): boolean {
		const nilai = terbaca(fisik[i.barangId] ?? '');
		return !!nilai && keSen(nilai) > keSen(i.qtyBuku);
	}

	/** Pilihan yang tersembunyi tidak ikut dikirim. */
	const asalTerpilih = (i: OpnameItem) => (berlebih(i) ? (asal[i.barangId] ?? '') : '');

	let belumDisimpan = $derived(
		opname?.item.some(
			(i) =>
				terbaca(fisik[i.barangId] ?? '') !== i.qtyFisik || asalTerpilih(i) !== (i.asalItemId ?? '')
		) ?? false
	);

	const pilihanAsal = (i: OpnameItem) =>
		penyaluran
			.filter((t) => t.unitId === opname!.unitId && t.tanggal <= opname!.tanggal)
			.flatMap((t) =>
				t.item
					.filter((x) => x.barangId === i.barangId)
					.map((x) => ({
						id: x.id,
						nomor: t.nomorDokumen,
						label: `${t.nomorDokumen}, ${t.tanggal}: ${tulisJumlah(x.qtyDasar)} ${x.satuanDasar}, ${rupiah(x.nilai)}`
					}))
			);

	function selisih(i: OpnameItem): string {
		const nilai = bisaIsi ? terbaca(fisik[i.barangId] ?? '') : i.qtyFisik;
		if (nilai === null || nilai === undefined) return '';
		const beda = keSen(nilai) - keSen(i.qtyBuku);
		if (!beda) return 'Sesuai';
		return `${beda > 0 ? 'Lebih' : 'Kurang'} ${tulisJumlah(dariSen(Math.abs(beda)))}`;
	}

	let cariItem = $state('');
	let saringHasil = $state('');
	let halamanItem = $state(1);
	let ukuranItem = $state(20);

	const hasilHitung = (i: OpnameItem) => selisih(i).split(' ')[0] || 'Belum dihitung';

	let cocok = $derived(
		(opname?.item ?? [])
			.map((i, n) => ({ i, n }))
			.filter(
				({ i }) =>
					i.barangNama.toLowerCase().includes(cariItem.trim().toLowerCase()) &&
					(!saringHasil || hasilHitung(i) === saringHasil)
			)
	);
	let tampil = $derived(potong(cocok, halamanItem, ukuranItem));

	const lembar = () => ({
		judul: `${judul} ${unit(opname!.unitId)}`,
		kolom: ['Barang', 'Satuan', 'Stok buku', 'Fisik', 'Selisih'],
		baris: cocok.map(({ i }) => {
			const isi = bisaIsi ? terbaca(fisik[i.barangId] ?? '') : i.qtyFisik;
			return [
				i.barangNama,
				i.satuanDasar,
				Number(i.qtyBuku),
				isi ? Number(isi) : 'Belum dihitung',
				selisih(i)
			];
		})
	});

	function periksaFisik() {
		const galatFisik = opname!.item.map((i) => {
			const isian = fisik[i.barangId] ?? '';
			return (
				angkaAmbigu(isian) ??
				(terbaca(isian) === undefined ? 'Angka nol atau lebih, paling banyak dua desimal' : null)
			);
		});
		const pertama = galatFisik.findIndex(Boolean);
		// Baris yang salah harus tampil, sekalipun sedang tersaring atau di halaman lain.
		if (pertama >= 0) {
			cariItem = '';
			saringHasil = '';
			halamanItem = Math.floor(pertama / ukuranItem) + 1;
		}
		return Object.fromEntries(galatFisik.map((pesan, n) => [`item[${n}].qtyFisik`, pesan]));
	}

	async function simpan() {
		tersimpan = '';
		pakai(
			await ambil(
				api.PUT('/api/opname/{id}/item', {
					params: { path: { id: opname!.id } },
					body: {
						item: opname!.item.map((i) => ({
							barangId: i.barangId,
							qtyFisik: terbaca(fisik[i.barangId] ?? '') ?? null,
							asalItemId: asalTerpilih(i) || undefined
						}))
					}
				})
			)
		);
		tersimpan = 'Hasil hitung tersimpan';
	}

	/** Petugas kedua pada berita acara; boleh dikosongkan lalu diisi tangan di cetakan. */
	let petugas = $state({ nama: '', nip: '', pangkat: '', jabatan: '' });
	let tempat = $state('');

	async function sahkan() {
		const hasil = await ambil(
			api.POST('/api/opname/{id}/sahkan', {
				params: { path: { id: opname!.id } },
				body: {
					nomorBa: nomorBa!,
					...(tempat && { tempat }),
					...(petugas.nama && { petugas })
				}
			})
		);
		pakai(hasil);
		tersimpan = 'Opname disahkan';
		nomorBa = null;
	}

	async function batalkan() {
		const hasil = await ambil(
			api.POST('/api/opname/{id}/batalkan', {
				params: { path: { id: opname!.id } },
				body: { alasan: alasan! }
			})
		);
		pakai(hasil);
		tersimpan = 'Opname dibatalkan';
		alasan = null;
	}
</script>

<svelte:head><title>{judul} - {identitas.nama}</title></svelte:head>

<KepalaHalaman
	{judul}
	induk={{ href: '/opname', label: 'Daftar opname' }}
	lencana={opname
		? {
				teks: NAMA_STATUS_OPNAME[opname.status],
				nada: opname.status === 'SAH' ? 'baik' : opname.status === 'DRAF' ? 'peringatan' : 'buruk'
			}
		: undefined}
>
	{#snippet aksi()}
		{#if opname?.status === 'SAH' && sesi.punya('opname:kelola')}
			<button type="button" class="bahaya" onclick={() => (alasan = '')}>Batalkan opname</button>
		{/if}
	{/snippet}
</KepalaHalaman>

{#if galat}
	<p role="alert">{galat}</p>
	<button type="button" onclick={() => muat(page.params.id!)}>Coba lagi</button>
{:else if !opname}
	<p role="status">Memuat data...</p>
{:else}
	{@const o = opname}
	<div class="ringkasan">
		<dl class="rinci">
			<div>
				<dt>Unit kerja</dt>
				<dd>{unit(o.unitId)}</dd>
			</div>
			<div>
				<dt>Tanggal opname</dt>
				<dd>{tanggalPendek(o.tanggal)}</dd>
			</div>
			{#if o.nomorBa}
				<div>
					<dt>Nomor berita acara</dt>
					<dd>{o.nomorBa}</dd>
				</div>
			{/if}
			{#if o.alasanBatal}
				<div>
					<dt>Alasan batal</dt>
					<dd>{o.alasanBatal}</dd>
				</div>
			{/if}
		</dl>
	</div>

	{#snippet tabel(errors: Record<string, string>)}
		{#if !o.item.length}
			<p>Belum ada barang yang bergerak di unit ini sampai tanggal opname.</p>
		{:else}
			<!-- Bisa difokus supaya tabel lebar dapat digeser dengan papan ketik. -->
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<div class="gulung" role="region" aria-label="Hitung fisik" tabindex="0">
				<table aria-label="Hitung fisik">
					<thead>
						<tr>
							<th scope="col">Barang</th>
							<th scope="col">Satuan</th>
							<th scope="col">Stok buku</th>
							<th scope="col">Fisik</th>
							<th scope="col">Selisih</th>
						</tr>
					</thead>
					<tbody>
						{#each tampil.baris as { i, n } (i.barangId)}
							{@const salah = errors[`item[${n}].qtyFisik`]}
							<tr>
								<th scope="row">{i.barangNama}</th>
								<td>{i.satuanDasar}</td>
								<td>{tulisJumlah(i.qtyBuku)}</td>
								<td>
									{#if bisaIsi}
										<input
											aria-label="Fisik {i.barangNama}"
											inputmode="decimal"
											bind:value={fisik[i.barangId]}
											aria-invalid={salah ? 'true' : undefined}
											aria-describedby={salah ? `salah-${n}` : undefined}
										/>
										{#if salah}<p id="salah-{n}" class="salah">{salah}</p>{/if}
									{:else}
										{i.qtyFisik === null ? 'Belum dihitung' : tulisJumlah(i.qtyFisik)}
									{/if}
								</td>
								<td>
									{selisih(i)}
									{#if bisaIsi && berlebih(i) && pilihanAsal(i).length}
										{@const salahAsal = errors[`item[${n}].asalItemId`]}
										<select
											aria-label="Asal kelebihan {i.barangNama}"
											bind:value={asal[i.barangId]}
											aria-invalid={salahAsal ? 'true' : undefined}
											aria-describedby={salahAsal ? `salah-asal-${n}` : undefined}
										>
											<option value="">Harga penerimaan terakhir unit ini</option>
											{#each pilihanAsal(i) as p (p.id)}
												<option value={p.id}>{p.label}</option>
											{/each}
										</select>
										{#if salahAsal}<p id="salah-asal-{n}" class="salah">{salahAsal}</p>{/if}
									{:else if !bisaIsi && i.asalItemId}
										{@const sumber = pilihanAsal(i).find((p) => p.id === i.asalItemId)}
										<p class="sumber">
											{sumber ? `Harga dari penyaluran ${sumber.nomor}` : 'Harga dari penyaluran asal'}
										</p>
									{/if}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
			{#if !cocok.length}<p role="status">Tidak ada barang yang cocok dengan saringan.</p>{/if}
			<Paginasi
				judul="Hitung fisik"
				halaman={tampil.halaman}
				jumlahHalaman={tampil.jumlahHalaman}
				total={cocok.length}
				ukuran={ukuranItem}
				onhalaman={(h) => (halamanItem = h)}
				onukuran={(u) => {
					ukuranItem = u;
					halamanItem = 1;
				}}
			/>
		{/if}
	{/snippet}

	<p role="status">{tersimpan}</p>

	{#if o.item.length}
		<div class="alat tak-cetak" role="search" aria-label="Saring hitung fisik">
			<input
				type="search"
				aria-label="Cari barang"
				placeholder="Cari barang"
				bind:value={cariItem}
				oninput={() => (halamanItem = 1)}
			/>
			<select
				aria-label="Saring selisih"
				bind:value={saringHasil}
				onchange={() => (halamanItem = 1)}
			>
				<option value="">Selisih: semua</option>
				<option>Sesuai</option>
				<option>Lebih</option>
				<option>Kurang</option>
				<option>Belum dihitung</option>
			</select>
			<div class="kanan"><MenuEkspor {lembar} mati={!cocok.length} /></div>
		</div>
	{/if}

	{#if bisaIsi}
		<div class="hitung">
			<Formulir periksa={periksaFisik} onkirim={simpan} tombol="Simpan hasil hitung">
				{#snippet children(errors)}
					{@render tabel(errors)}
				{/snippet}
			</Formulir>
			<div class="pengesahan">
				{#if belumDisimpan}
					<p id="perlu-simpan">Simpan hasil hitung sebelum mengesahkan.</p>
				{/if}
				<button
					type="button"
					aria-disabled={belumDisimpan}
					aria-describedby={belumDisimpan ? 'perlu-simpan' : undefined}
					onclick={() => {
						if (!belumDisimpan) nomorBa = '';
					}}
				>
					Sahkan opname
				</button>
			</div>
		</div>
	{:else}
		{@render tabel({})}
		{#if o.status === 'SAH'}
			<p>
				Selisih dicatat sebagai transaksi koreksi bernomor {o.nomorBa}.
				<a href={ke('/transaksi')}>Lihat daftar transaksi</a>
			</p>
		{:else if o.status === 'BATAL'}
			<p>Transaksi koreksi bernomor {o.nomorBa} sudah dibatalkan.</p>
		{/if}
	{/if}
{/if}

<Dialog judul="Sahkan opname" terbuka={nomorBa !== null} ontutup={() => (nomorBa = null)}>
	{#if nomorBa !== null}
		<p>Setelah disahkan, opname tidak bisa diubah. Selisih dicatat sebagai koreksi stok.</p>
		<Formulir
			periksa={() => ({ nomorBa: cekWajib(nomorBa ?? '') })}
			onkirim={sahkan}
			tombol="Ya, sahkan"
		>
			{#snippet children(errors)}
				{#if nomorBa !== null}
					<Isian
						label="Nomor berita acara"
						name="nomorBa"
						bind:value={nomorBa}
						galat={errors.nomorBa}
					/>
					<Isian label="Tempat pemeriksaan" name="tempat" opsional bind:value={tempat} />
					<fieldset>
						<legend>Petugas kedua pada berita acara</legend>
						<Isian label="Nama petugas" name="petugasNama" opsional bind:value={petugas.nama} />
						<Isian label="NIP petugas" name="petugasNip" opsional bind:value={petugas.nip} />
						<Isian
							label="Pangkat/golongan petugas"
							name="petugasPangkat"
							opsional
							bind:value={petugas.pangkat}
						/>
						<Isian
							label="Jabatan petugas"
							name="petugasJabatan"
							opsional
							bind:value={petugas.jabatan}
						/>
					</fieldset>
				{/if}
			{/snippet}
		</Formulir>
	{/if}
</Dialog>

<Dialog judul="Batalkan opname" terbuka={alasan !== null} ontutup={() => (alasan = null)}>
	{#if alasan !== null}
		<p>Semua transaksi koreksi dari opname ini ikut dibatalkan, dan stok dihitung ulang.</p>
		<Formulir
			periksa={() => ({ alasan: cekWajib(alasan ?? '') })}
			onkirim={batalkan}
			tombol="Ya, batalkan"
		>
			{#snippet children(errors)}
				{#if alasan !== null}
					<Isian label="Alasan" name="alasan" bind:value={alasan} galat={errors.alasan} />
				{/if}
			{/snippet}
		</Formulir>
	{/if}
</Dialog>

<style>
	.ringkasan {
		margin-bottom: 1.25rem;
		padding: 1.25rem;
		background: var(--permukaan);
		border: 1px solid var(--garis);
		border-radius: var(--radius-kartu);
		box-shadow: var(--bayang);
	}

	.alat {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin-bottom: 0.75rem;
	}

	.alat > input,
	.alat > select {
		flex: 0 1 16rem;
		min-width: 0;
	}

	.kanan {
		margin-left: auto;
	}

	.hitung :global(form) {
		max-width: none;
	}

	.gulung {
		overflow-x: auto;
	}

	table {
		width: 100%;
		border-collapse: collapse;
	}

	th,
	td {
		padding: 0.5rem 0.75rem;
		text-align: left;
		vertical-align: top;
		border-bottom: 1px solid var(--garis);
	}

	thead th {
		background: var(--permukaan-redup);
		white-space: nowrap;
	}

	tbody th {
		font-weight: 400;
	}

	td select {
		display: block;
		width: 100%;
		max-width: 24rem;
		min-height: 2.75rem;
		margin-top: 0.25rem;
		font: inherit;
		color: inherit;
		background: var(--permukaan);
		border: 1px solid var(--teks-redup);
		border-radius: var(--radius);
	}

	.sumber {
		margin: 0.25rem 0 0;
		font-size: 0.875rem;
	}

	td input {
		width: 8rem;
		min-height: 2.75rem;
		padding: 0.5rem 0.75rem;
		font: inherit;
		color: inherit;
		border: 1px solid var(--teks-redup);
		border-radius: var(--radius);
	}

	[aria-invalid='true'] {
		border: 2px solid var(--bahaya);
	}

	.salah {
		margin: 0.25rem 0 0;
		font-size: 0.875rem;
		color: var(--bahaya);
	}

	.pengesahan {
		margin-top: 1.5rem;
		text-align: right;
	}

	/* Di ponsel, kolom Fisik harus terlihat utuh saat menghitung di gudang. */
	@media (max-width: 40rem) {
		.alat > input,
		.alat > select {
			flex-basis: 100%;
		}

		th,
		td {
			padding: 0.5rem 0.375rem;
		}

		td input {
			width: 5rem;
		}
	}
</style>
