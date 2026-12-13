<script lang="ts">
	import { page } from '$app/state';
	import { dariSen, keSen, rupiah, tulisJumlah } from '#lib/angka.ts';
	import { ambil, api, GalatApi } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { sesi } from '#lib/auth.svelte.ts';
	import Dialog from '#lib/komponen/Dialog.svelte';
	import Formulir from '#lib/komponen/Formulir.svelte';
	import Isian from '#lib/komponen/Isian.svelte';
	import {
		adalahMasuk,
		berbiaya,
		hargaPerDasar,
		LABEL_BIAYA,
		LABEL_JENIS
	} from '#lib/transaksi.ts';
	import { cekWajib } from '#lib/validasi.ts';
	import { namaUnit } from '#lib/unit.ts';

	type Transaksi = components['schemas']['Transaksi'];
	type Item = components['schemas']['TransaksiItem'];

	let transaksi = $state.raw<Transaksi | null>(null);
	let unit = $state.raw<(id: string) => string>((id) => id);
	let galat = $state('');
	/** null bila dialog pembatalan tertutup. */
	let alasan = $state<string | null>(null);

	async function muat(id: string) {
		galat = '';
		try {
			const [hasil, nama] = await Promise.all([
				ambil(api.GET('/api/transaksi/{id}', { params: { path: { id } } })),
				namaUnit(sesi.punya('unit:baca'))
			]);
			if (id !== page.params.id) return;
			unit = nama;
			transaksi = hasil;
		} catch (sebab) {
			if (!(sebab instanceof GalatApi)) throw sebab;
			galat = sebab.message;
		}
	}

	$effect(() => {
		transaksi = null;
		muat(page.params.id!);
	});

	const jumlah = (i: Item) => {
		const dasar = `${tulisJumlah(i.qtyDasar)} ${i.satuanDasar}`;
		if (i.satuan !== i.satuanDasar) return `${tulisJumlah(i.qty)} ${i.satuan} (${dasar})`;
		return dasar;
	};

	/** Harga per satuan dasar, hanya untuk ditampilkan. */
	const perDasar = (nilai: string, qtyDasar: string) =>
		rupiah(dariSen(hargaPerDasar(keSen(nilai), keSen(qtyDasar))));

	async function batalkan() {
		const id = transaksi!.id;
		const hasil = await ambil(
			api.POST('/api/transaksi/{id}/batalkan', {
				params: { path: { id } },
				body: { alasan: alasan! }
			})
		);
		transaksi = hasil;
		alasan = null;
	}
</script>

<svelte:head><title>{transaksi?.nomorDokumen ?? 'Transaksi'} - SIMDIA</title></svelte:head>

<p><a href="/transaksi">Kembali ke daftar transaksi</a></p>

{#if galat}
	<h1>Transaksi</h1>
	<p role="alert">{galat}</p>
	<button type="button" onclick={() => muat(page.params.id!)}>Coba lagi</button>
{:else if !transaksi}
	<p role="status">Memuat data...</p>
{:else}
	{@const t = transaksi}
	{@const masuk = adalahMasuk(t.jenis)}
	<h1>Transaksi {t.nomorDokumen}</h1>

	<dl>
		<dt>Jenis</dt>
		<dd>{LABEL_JENIS[t.jenis]}</dd>
		<dt>Tanggal</dt>
		<dd>{t.tanggal}</dd>
		<dt>Unit kerja</dt>
		<dd>{unit(t.unitId)}</dd>
		{#if t.unitTujuanId}
			<dt>Unit tujuan</dt>
			<dd>{unit(t.unitTujuanId)}</dd>
		{/if}
		{#if t.penerima}
			<dt>Penerima</dt>
			<dd>{t.penerima}</dd>
		{/if}
		{#if t.sumber}
			<dt>Sumber</dt>
			<dd>{t.sumber}</dd>
		{/if}
		{#if t.keterangan}
			<dt>Keterangan</dt>
			<dd>{t.keterangan}</dd>
		{/if}
		<dt>Status</dt>
		<dd>{t.status === 'AKTIF' ? 'Aktif' : 'Dibatalkan'}</dd>
		{#if t.opnameId}
			<dt>Asal</dt>
			<dd>
				{#if sesi.punya('opname:baca')}
					<a href="/opname/{t.opnameId}">Koreksi hasil stock opname</a>
				{:else}
					Koreksi hasil stock opname
				{/if}
			</dd>
		{/if}
		{#if t.alasanBatal}
			<dt>Alasan batal</dt>
			<dd>{t.alasanBatal}</dd>
		{/if}
	</dl>

	{#each t.item as i (i.id)}
		<section>
			<h2>{i.barangNama}</h2>
			<p class="rincian-baris">
				<span>Jumlah {jumlah(i)}</span>
				{#if i.hargaSatuan !== undefined}
					<span>Harga {rupiah(i.hargaSatuan)} per {i.satuan}</span>
				{/if}
				{#if i.asalItemId}<span>Harga mengikuti penyaluran asal</span>{/if}
				{#if berbiaya(t.jenis)}
					<span>Nilai harga {rupiah(i.nilaiHarga)}</span>
					<span>Biaya dibagi {rupiah(i.biayaDibagi)}</span>
				{/if}
				<span>Nilai {rupiah(i.nilai)}</span>
				<span>≈ {perDasar(i.nilai, i.qtyDasar)} per {i.satuanDasar}</span>
			</p>

			{#if !masuk}
				<!-- Bisa difokus supaya tabel lebar dapat digeser dengan papan ketik. -->
				<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
				<div class="gulung" role="region" aria-label="Alokasi {i.barangNama}" tabindex="0">
					<table>
						<caption>Alokasi harga beli {i.barangNama}</caption>
						<thead>
							<tr>
								<th scope="col">Dokumen penerimaan</th>
								<th scope="col">Tanggal beli</th>
								<th scope="col">Jumlah</th>
								<th scope="col">Harga per {i.satuanDasar}</th>
								<th scope="col">Nilai</th>
							</tr>
						</thead>
						<tbody>
							{#each i.alokasi as a, n (n)}
								<tr>
									<td>{a.lapisanDokumen}</td>
									<td>{a.tanggalBeli}</td>
									<td>{tulisJumlah(a.qtyDasar)} {i.satuanDasar}</td>
									<td>≈ {perDasar(a.nilai, a.qtyDasar)}</td>
									<td>{rupiah(a.nilai)}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{/if}
		</section>
	{/each}

	{#if t.biaya.length}
		<h2>Biaya perolehan</h2>
		<ul>
			{#each t.biaya as b, n (n)}
				<li>
					{LABEL_BIAYA[b.jenis]}
					{rupiah(b.nilai)}{b.keterangan ? ` (${b.keterangan})` : ''}
				</li>
			{/each}
		</ul>
	{/if}

	<p data-testid="total" class="total">Total {rupiah(t.total)}</p>

	{#if t.status === 'AKTIF' && !t.opnameId && sesi.punya('transaksi:batalkan')}
		<button type="button" onclick={() => (alasan = '')}>Batalkan transaksi</button>
	{/if}
{/if}

<Dialog judul="Batalkan transaksi" terbuka={alasan !== null} ontutup={() => (alasan = null)}>
	{#if alasan !== null}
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
	dt {
		font-weight: 600;
	}

	dd {
		margin: 0 0 0.5rem;
		overflow-wrap: anywhere;
	}

	section {
		margin-bottom: 1.5rem;
	}

	.rincian-baris {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 1.25rem;
	}

	.gulung {
		overflow-x: auto;
	}

	table {
		width: 100%;
		max-width: 56rem;
		border-collapse: collapse;
	}

	caption {
		text-align: left;
		font-weight: 600;
		margin-bottom: 0.25rem;
	}

	th,
	td {
		padding: 0.5rem 0.75rem;
		text-align: left;
		border-bottom: 1px solid #c4c4c4;
		white-space: nowrap;
	}

	th {
		background: #f2f2f2;
	}

	.total {
		font-size: 1.25rem;
		font-weight: 700;
	}
</style>
