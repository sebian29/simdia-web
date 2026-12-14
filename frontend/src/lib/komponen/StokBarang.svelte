<script lang="ts">
	import { dariSen, keSen, rupiah, tulisJumlah, uraiSatuan } from '#lib/angka.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { hargaPerDasar } from '#lib/transaksi.ts';

	type Skema = components['schemas'];

	type Props = {
		barang: Skema['Barang'];
		/** Sisa pada tanggal transaksi; undefined berarti tidak ada stok. */
		stok: Skema['Stok'] | undefined;
		/** Sisa hari ini, bila transaksi bertanggal mundur. */
		stokKini?: Skema['Stok'];
		tanggalMundur: boolean;
		tanggal: string;
		/** Total yang diminta semua baris barang ini, satuan dasar, seperseratus. */
		diminta: number;
	};

	let { barang, stok, stokKini, tanggalMundur, tanggal, diminta }: Props = $props();

	let sisa = $derived(stok ? keSen(stok.qty) : 0);
	let sisaKini = $derived(stokKini ? keSen(stokKini.qty) : 0);
	let setelah = $derived(sisa - diminta);

	const tulis = (qty: number) => `${tulisJumlah(dariSen(qty))} ${barang.satuanDasar}`;
	const urai = (qty: number) =>
		barang.satuan.length && qty > 0
			? ` (${uraiSatuan(dariSen(qty), barang.satuan, barang.satuanDasar)})`
			: '';
</script>

<div class="stok" class:kurang={setelah < 0 || sisa === 0} data-testid="stok" role="status">
	<p class="angka">
		<span>Sisa stok <strong>{tulis(sisa)}</strong>{urai(sisa)}</span>
		{#if diminta > 0 && setelah >= 0}
			<span>Setelah dikeluarkan <strong>{tulis(setelah)}</strong></span>
		{/if}
	</p>
	{#if sisa === 0}
		<p class="peringatan">Stok barang ini habis di unit terpilih pada {tanggal}.</p>
	{:else if setelah < 0}
		<p class="peringatan">Melebihi sisa stok, kurang {tulis(-setelah)}.</p>
	{/if}
	{#if tanggalMundur && sisaKini < sisa}
		<p class="peringatan">
			Sisa hari ini hanya {tulis(sisaKini)}; transaksi sesudah {tanggal} sudah memakai sebagian stok.
		</p>
	{/if}
	{#if stok}
		<details>
			<summary>Harga beli yang tersisa ({stok.lapisan.length})</summary>
			<ul>
				{#each stok.lapisan as l, i (i)}
					<li>
						{tulis(keSen(l.qtyDasar))} × {rupiah(
							dariSen(hargaPerDasar(keSen(l.nilai), keSen(l.qtyDasar)))
						)}, dibeli {l.tanggalBeli} ({l.lapisanDokumen})
					</li>
				{/each}
			</ul>
		</details>
	{/if}
</div>

<style>
	.stok {
		margin: 0 0 1rem;
		padding: 0.625rem 0.75rem;
		background: var(--info-latar);
		border: 1px solid var(--info-garis);
		border-radius: var(--radius);
	}

	.kurang {
		background: var(--bahaya-latar);
		border-color: var(--bahaya-garis);
	}

	p {
		margin: 0;
	}

	.angka {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 1.5rem;
	}

	.peringatan {
		margin-top: 0.25rem;
		font-weight: 600;
		color: var(--bahaya);
	}

	details {
		margin-top: 0.25rem;
	}

	summary {
		cursor: pointer;
		min-height: 2rem;
		align-content: center;
	}

	ul {
		margin: 0.25rem 0 0;
		padding-left: 1.25rem;
	}
</style>
