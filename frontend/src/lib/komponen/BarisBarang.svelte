<script module lang="ts">
	import type { components } from '#lib/api/schema.d.ts';

	/** Isian satu baris; angka disimpan sebagai teks yang diketik. */
	export type IsianBaris = {
		kunci: string;
		barangId: string;
		satuan: string;
		qty: string;
		harga: string;
		asalItemId: string;
		/** Bagian biaya untuk pembagian manual. */
		bagian: string;
	};

	/** Angka turunan isian, seperseratus; null bila belum bisa dihitung. */
	export type HitunganBaris = {
		qtyDasar: number | null;
		nilaiHarga: number | null;
		biayaDibagi: number | null;
		nilai: number | null;
	};

	export type PosisiStok = {
		tanggal: string;
		mundur: boolean;
		/** Sisa per barang pada tanggal transaksi dan hari ini. */
		padaTanggal: Map<string, components['schemas']['Stok']>;
		kini: Map<string, components['schemas']['Stok']>;
		/** Total diminta per barang, satuan dasar, seperseratus. */
		diminta: Map<string, number>;
	};
</script>

<script lang="ts">
	import { dariSen, keDesimal, rupiah, tulisJumlah, uraiSatuan } from '#lib/angka.ts';
	import Isian from '#lib/komponen/Isian.svelte';
	import StokBarang from '#lib/komponen/StokBarang.svelte';
	import { adalahMasuk, berbiaya, hargaPerDasar, type JenisTransaksi } from '#lib/transaksi.ts';
	import { tulisFaktor } from '#lib/validasi.ts';

	type Barang = components['schemas']['Barang'];

	type Props = {
		nomor: number;
		baris: IsianBaris;
		jenis: JenisTransaksi;
		daftarBarang: Barang[];
		/** Baris penyaluran yang bisa menjadi asal koreksi; null selama belum dimuat. */
		opsiAsal: { id: string; barangId: string; label: string }[] | null;
		manual: boolean;
		hitungan: HitunganBaris;
		galat: (isian: string) => string | undefined;
		onhapus?: () => void;
		/** Hanya untuk pengeluaran; null selama belum dimuat. */
		stok?: PosisiStok | null;
	};

	let {
		nomor,
		baris = $bindable(),
		jenis,
		daftarBarang,
		opsiAsal,
		manual,
		hitungan,
		galat,
		onhapus,
		stok
	}: Props = $props();

	let barang = $derived(daftarBarang.find((b) => b.id === baris.barangId));
	let asal = $derived((opsiAsal ?? []).filter((a) => a.barangId === baris.barangId));
	let koreksi = $derived(jenis === 'KOREKSI_TAMBAH');
	let pakaiHarga = $derived(adalahMasuk(jenis) && !(koreksi && baris.asalItemId));

	const labelBarang = (b: Barang) =>
		daftarBarang.some((lain) => lain.id !== b.id && lain.nama === b.nama)
			? `${b.nama} (${b.kode}.${b.nusp})`
			: b.nama;

	const dibaca = (isian: string) => {
		const nilai = keDesimal(isian);
		return nilai === null ? '' : `Terbaca ${rupiah(nilai)}`;
	};

	$effect(() => {
		if (!barang) return;
		const dikenal = [barang.satuanDasar, ...barang.satuan.map((s) => s.satuan)];
		if (!dikenal.includes(baris.satuan)) baris.satuan = barang.satuanDasar;
	});

	// Asal yang tidak lagi cocok (barang, unit, atau tanggal diganti) tidak boleh ikut terkirim.
	$effect(() => {
		if (baris.asalItemId && opsiAsal && !asal.some((a) => a.id === baris.asalItemId)) {
			baris.asalItemId = '';
		}
	});
</script>

<fieldset>
	<legend>Baris {nomor}</legend>

	<div class="kolom">
		<div class="lebar">
			<Isian label="Barang" name="barang-{baris.kunci}" bind:value={baris.barangId} galat={galat('barangId')}>
				<option value="">Pilih barang</option>
				{#each daftarBarang as b (b.id)}
					<option value={b.id}>{labelBarang(b)}</option>
				{/each}
			</Isian>
		</div>
		<Isian label="Satuan" name="satuan-{baris.kunci}" bind:value={baris.satuan} galat={galat('satuan')}>
			{#if barang}
				<option value={barang.satuanDasar}>{barang.satuanDasar}</option>
				{#each barang.satuan as s (s.satuan)}
					<option value={s.satuan}>
						{s.satuan} ({tulisFaktor(s.faktor)} {barang.satuanDasar})
					</option>
				{/each}
			{/if}
		</Isian>
		<Isian
			label="Jumlah"
			name="qty-{baris.kunci}"
			inputmode="decimal"
			bind:value={baris.qty}
			galat={galat('qty')}
		/>
		{#if pakaiHarga}
			<Isian
				label="Harga satuan"
				name="harga-{baris.kunci}"
				inputmode="decimal"
				opsional={koreksi}
				petunjuk={[
					koreksi ? 'Kosongkan untuk memakai harga penerimaan terakhir di unit ini.' : '',
					`Per ${baris.satuan || 'satuan'}. ${dibaca(baris.harga)}`
				]
					.join(' ')
					.trim()}
				bind:value={baris.harga}
				galat={galat('hargaSatuan')}
			/>
		{/if}
		{#if koreksi}
			<div class="lebar">
				<Isian
					label="Penyaluran asal"
					name="asal-{baris.kunci}"
					opsional
					petunjuk="Pilih bila barang kembali dari penyaluran, supaya memakai harga belinya"
					bind:value={baris.asalItemId}
					galat={galat('asalItemId')}
				>
					<option value="">Tanpa asal</option>
					{#each asal as a (a.id)}
						<option value={a.id}>{a.label}</option>
					{/each}
				</Isian>
			</div>
		{/if}
		{#if manual && berbiaya(jenis)}
			<Isian
				label="Bagian biaya"
				name="bagian-{baris.kunci}"
				inputmode="decimal"
				opsional
				petunjuk={dibaca(baris.bagian)}
				bind:value={baris.bagian}
				galat={galat('biayaDibagi')}
			/>
		{/if}
	</div>

	{#if barang && stok}
		<StokBarang
			{barang}
			stok={stok.padaTanggal.get(barang.id)}
			stokKini={stok.kini.get(barang.id)}
			tanggalMundur={stok.mundur}
			tanggal={stok.tanggal}
			diminta={stok.diminta.get(barang.id) ?? 0}
		/>
	{/if}

	{#if barang && hitungan.qtyDasar}
		<p class="hitungan">
			{#if baris.satuan !== barang.satuanDasar}
				<span>= {tulisJumlah(dariSen(hitungan.qtyDasar))} {barang.satuanDasar}</span>
			{:else if barang.satuan.length}
				<span>{uraiSatuan(dariSen(hitungan.qtyDasar), barang.satuan, barang.satuanDasar)}</span>
			{/if}
			{#if hitungan.nilai !== null && hitungan.nilai >= 0}
				{#if berbiaya(jenis)}
					<span>Nilai harga {rupiah(dariSen(hitungan.nilaiHarga!))}</span>
					<span>Biaya dibagi {rupiah(dariSen(hitungan.biayaDibagi!))}</span>
				{/if}
				<span>Nilai {rupiah(dariSen(hitungan.nilai))}</span>
				<span>
					≈ {rupiah(dariSen(hargaPerDasar(hitungan.nilai, hitungan.qtyDasar)))} per {barang.satuanDasar}
				</span>
			{/if}
		</p>
	{/if}

	{#if onhapus}
		<button type="button" onclick={onhapus}>Hapus baris {nomor}</button>
	{/if}
</fieldset>

<style>
	fieldset {
		min-width: 0;
		margin: 0 0 1rem;
		border: 1px solid var(--garis);
	}

	legend {
		font-weight: 600;
	}

	.kolom {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		gap: 0 0.75rem;
	}

	.kolom > :global(*) {
		flex: 1 1 10rem;
		min-width: 0;
	}

	.lebar {
		flex-basis: 100%;
	}

	.hitungan {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 1.25rem;
		margin: 0 0 0.75rem;
	}
</style>
