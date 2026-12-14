<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { rupiah, tulisJumlah } from '#lib/angka.ts';
	import { ambil, api, GalatApi } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { sesi, siapkanCsrf } from '#lib/auth.svelte.ts';
	import { identitas } from '#lib/identitas.svelte.ts';
	import Dialog from '#lib/komponen/Dialog.svelte';
	import Formulir from '#lib/komponen/Formulir.svelte';
	import Isian from '#lib/komponen/Isian.svelte';
	import KepalaHalaman from '#lib/komponen/KepalaHalaman.svelte';
	import Paginasi from '#lib/komponen/Paginasi.svelte';
	import { potong } from '#lib/tabel.ts';
	import { tanggalPendek } from '#lib/periode.ts';
	import { hariIni } from '#lib/transaksi.ts';
	import { cekWajib } from '#lib/validasi.ts';

	type Skema = components['schemas'];
	type TutupBuku = Skema['TutupBuku'];

	const STATUS = {
		MENUNGGU_PENGGUNA: { teks: 'Menunggu Pengguna Barang', nada: 'peringatan' },
		MENUNGGU_PENGELOLA: { teks: 'Menunggu Pengelola', nada: 'peringatan' },
		DISAHKAN: { teks: 'Disahkan', nada: 'baik' },
		DITOLAK: { teks: 'Ditolak', nada: 'buruk' }
	} as const;
	const AKSI = {
		DIAJUKAN: 'Diajukan',
		DISETUJUI: 'Disetujui Pengguna Barang',
		DISAHKAN: 'Disahkan Pengelola',
		DITOLAK: 'Ditolak'
	};

	// Yang lazim ditutup adalah tahun yang baru lewat.
	const tahunIni = Number(hariIni().slice(0, 4));
	const TAHUN = Array.from({ length: 6 }, (_, n) => String(tahunIni - n));

	let daftar = $state.raw<TutupBuku[] | null>(null);
	let unit = $state.raw<Skema['Unit'][]>([]);
	let pilihan = $state({ unitId: '', tahun: String(tahunIni - 1) });
	let kurang = $state.raw<string[] | null>(null);
	let galat = $state('');
	let pesan = $state('');
	let sibuk = $state(false);

	/** Pengajuan yang sedang dibuka, beserta saldonya. */
	let rincian = $state.raw<TutupBuku | null>(null);
	let alasan = $state<string | null>(null);
	let halaman = $state(1);
	let ukuran = $state(10);
	let cari = $state('');
	let saldoCocok = $derived(
		(rincian?.saldo ?? []).filter((s) =>
			s.barangNama.toLowerCase().includes(cari.trim().toLowerCase())
		)
	);
	let saldo = $derived(potong(saldoCocok, halaman, ukuran));

	const TAHAP = [
		['Diajukan', 'Pengurus Barang unit'],
		['Disetujui', 'Pengguna Barang'],
		['Disahkan', 'Pengurus Barang Pengelola']
	];
	/** Jumlah tahap yang sudah dilalui pengajuan yang dibuka. */
	const dilalui = $derived(
		rincian
			? { MENUNGGU_PENGGUNA: 1, MENUNGGU_PENGELOLA: 2, DISAHKAN: 3, DITOLAK: 0 }[rincian.status]
			: 0
	);

	const bolehAjukan = $derived(sesi.punya('tutupbuku:ajukan'));
	let terpilih = $derived(
		daftar?.find((t) => t.unitId === pilihan.unitId && String(t.tahun) === pilihan.tahun)
	);

	async function jalankan(aksi: () => Promise<void>) {
		galat = pesan = '';
		sibuk = true;
		try {
			await aksi();
		} catch (sebab) {
			if (!(sebab instanceof GalatApi)) throw sebab;
			galat = sebab.message;
		} finally {
			sibuk = false;
		}
	}

	const muat = () =>
		jalankan(async () => {
			daftar = await ambil(api.GET('/api/tutup-buku'));
			if (!bolehAjukan || unit.length) return;
			unit = await ambil(api.GET('/api/unit'));
			const sendiri = sesi.saya?.peran[0]?.unitId;
			pilihan.unitId = (unit.find((u) => u.id === sendiri) ?? unit[0])?.id ?? '';
		});

	onMount(muat);

	async function periksaSyarat() {
		kurang = null;
		const { unitId, tahun } = pilihan;
		if (!unitId) return;
		const hasil = await ambil(
			api.GET('/api/tutup-buku/syarat', {
				params: { query: { unitId, tahun: Number(tahun) } }
			})
		).catch((sebab) => {
			if (!(sebab instanceof GalatApi)) throw sebab;
			galat = sebab.message;
			return null;
		});
		if (hasil && unitId === pilihan.unitId && tahun === pilihan.tahun) kurang = hasil.kurang;
	}

	$effect(() => {
		void [pilihan.unitId, pilihan.tahun, daftar];
		if (bolehAjukan) untrack(periksaSyarat);
	});

	const ajukan = () =>
		jalankan(async () => {
			await siapkanCsrf();
			await ambil(
				api.POST('/api/tutup-buku', {
					body: { unitId: pilihan.unitId, tahun: Number(pilihan.tahun) }
				})
			);
			daftar = await ambil(api.GET('/api/tutup-buku'));
			pesan = `Tutup buku ${pilihan.tahun} diajukan dan menunggu Pengguna Barang`;
		});

	const buka = (id: string) =>
		jalankan(async () => {
			halaman = 1;
			cari = '';
			alasan = null;
			rincian = await ambil(api.GET('/api/tutup-buku/{id}', { params: { path: { id } } }));
		});

	async function sesudahLangkah(teks: string) {
		rincian = null;
		alasan = null;
		daftar = await ambil(api.GET('/api/tutup-buku'));
		pesan = teks;
	}

	const lanjutkan = (aksi: 'setujui' | 'sahkan') =>
		jalankan(async () => {
			await siapkanCsrf();
			const params = { path: { id: rincian!.id } };
			await ambil(api.POST(`/api/tutup-buku/{id}/${aksi}`, { params }));
			await sesudahLangkah(
				aksi === 'setujui' ? 'Disetujui, diteruskan ke Pengelola' : 'Tutup buku disahkan'
			);
		});

	async function tolak() {
		await siapkanCsrf();
		await ambil(
			api.POST('/api/tutup-buku/{id}/tolak', {
				params: { path: { id: rincian!.id } },
				body: { alasan: alasan! }
			})
		);
		await sesudahLangkah('Pengajuan ditolak dan dikembalikan ke pengaju');
	}

	const waktu = (iso: string) =>
		new Date(iso).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
</script>

{#snippet lapisan(daftarLapisan: Skema['SaldoTutupBuku']['lapisan'])}
	{#each daftarLapisan as l, i (i)}
		<span class="lapisan">
			{tulisJumlah(l.qtyDasar)} dari {l.lapisanDokumen}
			({tanggalPendek(l.tanggalBeli)})
		</span>
	{/each}
{/snippet}

<svelte:head><title>Tutup buku - {identitas.nama}</title></svelte:head>

<KepalaHalaman
	judul="Tutup buku"
	uraian="Mengunci satu tahun. Saldo akhir yang disahkan menjadi saldo awal tahun berikutnya."
/>

<ol class="tahap" aria-label="Tahap persetujuan">
	<li><strong>1. Diajukan</strong> Pengurus Barang unit</li>
	<li><strong>2. Disetujui</strong> Pengguna Barang</li>
	<li><strong>3. Disahkan</strong> Pengurus Barang Pengelola</li>
</ol>

<p role="alert">{galat}</p>
<p role="status">{pesan}</p>

{#if bolehAjukan && unit.length}
	<section class="kartu ajukan" aria-labelledby="judul-ajukan">
		<h2 id="judul-ajukan">Ajukan tutup buku</h2>
		<div class="isian-baris">
			<Isian label="Unit kerja" name="unitId" bind:value={pilihan.unitId}>
				{#each unit as u (u.id)}<option value={u.id}>{u.nama}</option>{/each}
			</Isian>
			<Isian label="Tahun buku" name="tahun" bind:value={pilihan.tahun}>
				{#each TAHUN as t (t)}<option>{t}</option>{/each}
			</Isian>
		</div>
		{#if terpilih && terpilih.status !== 'DITOLAK'}
			<p>
				Tutup buku {pilihan.tahun} unit ini sudah diajukan: {STATUS[terpilih.status].teks}.
			</p>
		{:else if kurang?.length}
			<p>Belum bisa diajukan:</p>
			<ul>
				{#each kurang as k (k)}<li>{k}</li>{/each}
			</ul>
		{:else if kurang}
			<p>Kedua semester sudah ditutup. Siap diajukan.</p>
			<button type="button" class="utama" disabled={sibuk} onclick={ajukan}>
				Ajukan tutup buku {pilihan.tahun}
			</button>
		{:else}
			<p role="status">Memeriksa syarat...</p>
		{/if}
	</section>
{/if}

<h2>Daftar pengajuan</h2>
{#if daftar === null}
	{#if galat}
		<button type="button" onclick={muat}>Coba lagi</button>
	{:else}
		<p role="status">Memuat pengajuan...</p>
	{/if}
{:else if !daftar.length}
	<p>Belum ada pengajuan tutup buku. Ajukan setelah kedua semester satu tahun ditutup.</p>
{:else}
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div class="gulung" role="region" aria-label="Tabel pengajuan" tabindex="0">
		<table aria-label="Pengajuan tutup buku">
			<thead>
				<tr>
					<th scope="col">Unit kerja</th>
					<th scope="col">Tahun</th>
					<th scope="col">Status</th>
					<th scope="col" class="angka">Saldo akhir</th>
					<th scope="col">Tindakan</th>
				</tr>
			</thead>
			<tbody>
				{#each daftar as t (t.id)}
					<tr>
						<td>{t.unitNama}</td>
						<td>{t.tahun}</td>
						<td><span class="lencana {STATUS[t.status].nada}">{STATUS[t.status].teks}</span></td>
						<td class="angka">{rupiah(t.nilai)}</td>
						<td>
							<button type="button" onclick={() => buka(t.id)}>
								{t.tindakan.length ? 'Periksa' : 'Lihat'}
								<span class="tersembunyi">{t.unitNama} {t.tahun}</span>
							</button>
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
{/if}

<Dialog
	judul={rincian ? `Tutup buku ${rincian.tahun}, ${rincian.unitNama}` : 'Tutup buku'}
	terbuka={rincian !== null}
	ontutup={() => (rincian = null)}
	besar
>
	{#if rincian}
		<p data-fokus tabindex="-1">
			<span class="lencana {STATUS[rincian.status].nada}">{STATUS[rincian.status].teks}</span>
		</p>

		<ol class="langkah" aria-label="Kemajuan persetujuan">
			{#each TAHAP as [nama, oleh], i (nama)}
				<li class:lewat={i < dilalui} aria-current={i === dilalui ? 'step' : undefined}>
					<span class="nomor">{i + 1}</span>
					<span>
						<strong>{nama}</strong>
						<small>{oleh}{i < dilalui ? ', selesai' : i === dilalui ? ', ditunggu' : ''}</small>
					</span>
				</li>
			{/each}
		</ol>

		<div class="dua">
			<section aria-labelledby="judul-saldo-ringkas">
				<h3 id="judul-saldo-ringkas">
					{rincian.status === 'DISAHKAN'
						? `Saldo awal ${rincian.tahun + 1}`
						: `Saldo akhir 31 Desember ${rincian.tahun}`}
				</h3>
				<p class="nilai">{rupiah(rincian.nilai)}</p>
				<p class="redup">{rincian.jumlahBarang} barang</p>
			</section>
			<section aria-labelledby="judul-riwayat">
				<h3 id="judul-riwayat">Riwayat</h3>
				<ul class="riwayat">
					{#each rincian.riwayat as r, i (i)}
						<li>
							<strong>{AKSI[r.aksi]}</strong> oleh {r.pelaku}, {waktu(r.waktu)}
							{#if r.catatan}<span>Alasan: {r.catatan}</span>{/if}
						</li>
					{/each}
				</ul>
			</section>
		</div>

		{#if rincian.saldo?.length}
			<input
				type="search"
				class="cari"
				aria-label="Cari barang pada saldo"
				placeholder="Cari barang"
				bind:value={cari}
				oninput={() => (halaman = 1)}
				onkeydown={(e) => e.key === 'Enter' && e.preventDefault()}
			/>
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<div class="gulung" role="region" aria-label="Tabel saldo" tabindex="0">
				<table aria-label="Saldo per barang">
					<thead>
						<tr>
							<th scope="col">Barang</th>
							<th scope="col" class="angka">Jumlah</th>
							<th scope="col" class="angka">Nilai</th>
							<th scope="col">Lapisan harga</th>
						</tr>
					</thead>
					<tbody>
						{#each saldo.baris as s (s.barangId)}
							<tr>
								<td>{s.barangNama}</td>
								<td class="angka">{tulisJumlah(s.qty)} {s.satuanDasar}</td>
								<td class="angka">{rupiah(s.nilai)}</td>
								<td>
									{#if s.lapisan.length > 2}
										<details>
											<summary>{s.lapisan.length} lapisan</summary>
											{@render lapisan(s.lapisan)}
										</details>
									{:else}
										{@render lapisan(s.lapisan)}
									{/if}
								</td>
							</tr>
						{:else}
							<tr><td colspan="4">Tidak ada barang yang cocok.</td></tr>
						{/each}
					</tbody>
				</table>
			</div>
			<Paginasi
				judul="Saldo per barang"
				halaman={saldo.halaman}
				jumlahHalaman={saldo.jumlahHalaman}
				total={saldoCocok.length}
				{ukuran}
				onhalaman={(h) => (halaman = h)}
				onukuran={(u) => {
					ukuran = u;
					halaman = 1;
				}}
			/>
		{:else}
			<p>Tidak ada sisa persediaan pada akhir tahun.</p>
		{/if}

		{#if alasan !== null}
			<Formulir
				periksa={() => ({ alasan: cekWajib(alasan ?? '') })}
				onkirim={tolak}
				tombol="Tolak pengajuan"
				onbatal={() => (alasan = null)}
			>
				{#snippet children(errors)}
					{#if alasan !== null}
						<Isian
							label="Alasan penolakan"
							name="alasan"
							bind:value={alasan}
							galat={errors.alasan}
						/>
					{/if}
				{/snippet}
			</Formulir>
		{:else if rincian.tindakan.length}
			<div class="tindakan">
				{#if rincian.tindakan.includes('sahkan')}
					<p>Sesudah disahkan, tahun {rincian.tahun} tidak bisa dibuka lagi.</p>
				{/if}
				{#if rincian.tindakan.includes('setujui')}
					<button type="button" class="utama" disabled={sibuk} onclick={() => lanjutkan('setujui')}>
						Setujui
					</button>
				{/if}
				{#if rincian.tindakan.includes('sahkan')}
					<button type="button" class="utama" disabled={sibuk} onclick={() => lanjutkan('sahkan')}>
						Sahkan tutup buku
					</button>
				{/if}
				<button type="button" onclick={() => (alasan = '')}>Tolak</button>
			</div>
		{/if}
	{/if}
</Dialog>

<style>
	.tahap {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem 2rem;
		margin: 0 0 1rem;
		padding: 0;
		list-style: none;
		color: var(--teks-redup);
	}

	.tahap strong {
		display: block;
		color: var(--teks);
	}

	.ajukan {
		max-width: 46rem;
		margin-bottom: 1.5rem;
		padding: 1.25rem;
	}

	h2 {
		margin-top: 0;
		font-size: 1rem;
	}

	h3 {
		font-size: 0.9375rem;
	}

	.isian-baris {
		display: flex;
		flex-wrap: wrap;
		gap: 0 1rem;
	}

	.isian-baris :global(.isian) {
		flex: 1 1 12rem;
	}

	.gulung {
		position: relative;
		overflow-x: auto;
	}

	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.875rem;
	}

	th,
	td {
		padding: 0.5rem 0.75rem;
		text-align: left;
		vertical-align: top;
		border-bottom: 1px solid var(--garis);
	}

	.angka {
		text-align: right;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}

	.lapisan,
	.riwayat span {
		display: block;
	}

	.riwayat {
		padding-left: 1.25rem;
	}

	.tindakan {
		position: sticky;
		bottom: -1.5rem;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: flex-end;
		gap: 0.5rem;
		margin-top: 1rem;
		padding: 0.75rem 0 1.5rem;
		background: var(--permukaan);
		border-top: 1px solid var(--garis);
	}

	.tindakan p {
		flex: 1 1 14rem;
		margin: 0;
		color: var(--teks-redup);
	}

	.langkah {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(13rem, 100%), 1fr));
		gap: 0.5rem;
		margin: 0 0 1.25rem;
		padding: 0;
		list-style: none;
	}

	.langkah li {
		display: flex;
		align-items: center;
		gap: 0.625rem;
		padding: 0.625rem 0.75rem;
		border: 1px solid var(--garis);
		border-radius: var(--radius);
	}

	.langkah li[aria-current] {
		border: 2px solid var(--kuning);
	}

	.langkah small {
		display: block;
		color: var(--teks-redup);
	}

	.nomor {
		display: grid;
		flex: none;
		place-items: center;
		width: 1.75rem;
		height: 1.75rem;
		font-weight: 700;
		background: var(--permukaan-redup);
		border-radius: 50%;
	}

	.lewat .nomor {
		color: var(--atas-utama);
		background: var(--utama);
	}

	.dua {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(18rem, 100%), 1fr));
		gap: 0 2rem;
		margin-bottom: 1rem;
	}

	.dua h3 {
		margin: 0 0 0.25rem;
	}

	.dua p {
		margin: 0;
	}

	.nilai {
		font-size: 1.5rem;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}

	.redup {
		color: var(--teks-redup);
	}

	table[aria-label='Saldo per barang'] {
		min-width: 36rem;
	}

	.cari {
		width: min(20rem, 100%);
		margin-bottom: 0.5rem;
	}

	.tersembunyi {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
</style>
