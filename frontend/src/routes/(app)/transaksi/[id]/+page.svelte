<script lang="ts">
	import { identitas } from '#lib/identitas.svelte.ts';
	import { ke } from '#lib/alamat.ts';
	import { page } from '$app/state';
	import { dariSen, keSen, rupiah, tulisJumlah } from '#lib/angka.ts';
	import { ambil, api, GalatApi } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { sesi } from '#lib/auth.svelte.ts';
	import Dialog from '#lib/komponen/Dialog.svelte';
	import Formulir from '#lib/komponen/Formulir.svelte';
	import Isian from '#lib/komponen/Isian.svelte';
	import KepalaHalaman from '#lib/komponen/KepalaHalaman.svelte';
	import Tabel, { type Kolom } from '#lib/komponen/Tabel.svelte';
	import {
		adalahMasuk,
		berbiaya,
		hargaPerDasar,
		LABEL_BIAYA,
		LABEL_JENIS
	} from '#lib/transaksi.ts';
	import { tanggalPendek } from '#lib/periode.ts';
	import { cekWajib } from '#lib/validasi.ts';
	import { namaUnit } from '#lib/unit.ts';

	type Transaksi = components['schemas']['Transaksi'];
	type Item = components['schemas']['TransaksiItem'];

	let transaksi = $state.raw<Transaksi | null>(null);
	let unit = $state.raw<(id: string) => string>((id) => id);
	let galat = $state('');
	/** null bila dialog pembatalan tertutup. */
	let alasan = $state<string | null>(null);

	type Alokasi = Item['alokasi'][number];

	const kolomAlokasi = (i: Item): Kolom<Alokasi>[] => [
		{ judul: 'Dokumen penerimaan', isi: (a) => a.lapisanDokumen },
		{ judul: 'Tanggal beli', isi: (a) => a.tanggalBeli, tampil: (a) => tanggalPendek(a.tanggalBeli) },
		{ judul: 'Jumlah', isi: (a) => `${tulisJumlah(a.qtyDasar)} ${i.satuanDasar}` },
		{ judul: `Harga per ${i.satuanDasar}`, isi: (a) => `≈ ${perDasar(a.nilai, a.qtyDasar)}` },
		{ judul: 'Nilai', isi: (a) => rupiah(a.nilai), angka: (a) => Number(a.nilai) }
	];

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

<svelte:head><title>{transaksi?.nomorDokumen ?? 'Transaksi'} - {identitas.nama}</title></svelte:head>

{#if !transaksi}
	<KepalaHalaman judul="Transaksi" induk={{ href: '/transaksi', label: 'Daftar transaksi' }} />
	{#if galat}
		<p role="alert">{galat}</p>
		<button type="button" onclick={() => muat(page.params.id!)}>Coba lagi</button>
	{:else}
		<p role="status">Memuat data...</p>
	{/if}
{:else}
	{@const t = transaksi}
	{@const masuk = adalahMasuk(t.jenis)}
	<KepalaHalaman
		judul="Transaksi {t.nomorDokumen}"
		induk={{ href: '/transaksi', label: 'Daftar transaksi' }}
	>
		{#snippet aksi()}
			{#if t.status === 'AKTIF' && !t.opnameId && sesi.punya('transaksi:batalkan')}
				<button type="button" class="bahaya" onclick={() => (alasan = '')}>Batalkan transaksi</button>
			{/if}
		{/snippet}
	</KepalaHalaman>

	<div class="ringkasan">
		<dl class="rinci">
			<div>
				<dt>Jenis</dt>
				<dd>{LABEL_JENIS[t.jenis]}</dd>
			</div>
			<div>
				<dt>Tanggal</dt>
				<dd>{tanggalPendek(t.tanggal)}</dd>
			</div>
			<div>
				<dt>Unit kerja</dt>
				<dd>{unit(t.unitId)}</dd>
			</div>
			{#if t.unitTujuanId}
				<div>
					<dt>Unit tujuan</dt>
					<dd>{unit(t.unitTujuanId)}</dd>
				</div>
			{/if}
			{#if t.penerima}
				<div>
					<dt>Penerima</dt>
					<dd>{t.penerima}</dd>
				</div>
			{/if}
			{#if t.sumber}
				<div>
					<dt>Sumber</dt>
					<dd>{t.sumber}</dd>
				</div>
			{/if}
			{#if t.namaDokumen}
				<div>
					<dt>Nama dokumen</dt>
					<dd>{t.namaDokumen}</dd>
				</div>
			{/if}
			{#if t.sppbNomor}
				<div>
					<dt>Nomor SPPB</dt>
					<dd>{t.sppbNomor}</dd>
				</div>
			{/if}
			{#if t.sppbTanggal}
				<div>
					<dt>Tanggal SPPB</dt>
					<dd>{t.sppbTanggal}</dd>
				</div>
			{/if}
			{#if t.statusPenggunaan}
				<div>
					<dt>Status penggunaan</dt>
					<dd>{t.statusPenggunaan}</dd>
				</div>
			{/if}
			{#if t.keterangan}
				<div>
					<dt>Keterangan</dt>
					<dd>{t.keterangan}</dd>
				</div>
			{/if}
			<div>
				<dt>Status</dt>
				<dd>
					<span class="lencana {t.status === 'AKTIF' ? 'baik' : 'buruk'}">
						{t.status === 'AKTIF' ? 'Aktif' : 'Dibatalkan'}
					</span>
				</dd>
			</div>
			{#if t.opnameId}
				<div>
					<dt>Asal</dt>
					<dd>
						{#if sesi.punya('opname:baca')}
							<a href={ke(`/opname/${t.opnameId}`)}>Koreksi hasil stock opname</a>
						{:else}
							Koreksi hasil stock opname
						{/if}
					</dd>
				</div>
			{/if}
			{#if t.alasanBatal}
				<div>
					<dt>Alasan batal</dt>
					<dd>{t.alasanBatal}</dd>
				</div>
			{/if}
		</dl>
		<p data-testid="total" class="total">Total {rupiah(t.total)}</p>
	</div>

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
				<Tabel
					judul="Alokasi harga beli {i.barangNama}"
					labelCari="Cari alokasi {i.barangNama}"
					kolom={kolomAlokasi(i)}
					data={i.alokasi}
					ukuranAwal={10}
				/>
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
	.ringkasan {
		margin-bottom: 1.5rem;
		padding: 1.25rem;
		background: var(--permukaan);
		border: 1px solid var(--garis);
		border-radius: var(--radius-kartu);
		box-shadow: var(--bayang);
	}

	.total {
		margin: 1rem 0 0;
		padding-top: 1rem;
		font-size: 1.5rem;
		font-weight: 700;
		text-align: right;
		font-variant-numeric: tabular-nums;
		border-top: 1px solid var(--garis);
	}

	section {
		margin-bottom: 1.5rem;
	}

	.rincian-baris {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 1.25rem;
	}
</style>
