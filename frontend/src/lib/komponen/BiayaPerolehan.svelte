<script module lang="ts">
	import type { JenisBiaya } from '#lib/transaksi.ts';

	export type IsianBiaya = Record<JenisBiaya, string>;
</script>

<script lang="ts">
	import { dariSen, keDesimal, rupiah } from '#lib/angka.ts';
	import Isian from '#lib/komponen/Isian.svelte';
	import { LABEL_BIAYA } from '#lib/transaksi.ts';

	type Props = {
		biaya: IsianBiaya;
		keterangan: string;
		manual: boolean;
		onmanual: (manual: boolean) => void;
		/** Biaya dikurangi potongan, sen; null bila di luar jangkauan. */
		total: number | null;
		/** Total yang belum dibagi pada pembagian manual. */
		sisa: number | null;
		errors: Record<string, string>;
	};

	let {
		biaya = $bindable(),
		keterangan = $bindable(),
		manual,
		onmanual,
		total,
		sisa,
		errors
	}: Props = $props();

	const jenis = Object.keys(LABEL_BIAYA) as JenisBiaya[];

	const dibaca = (isian: string) => {
		const nilai = keDesimal(isian);
		return nilai === null ? undefined : rupiah(nilai);
	};
</script>

<fieldset>
	<legend>Biaya perolehan</legend>
	<div class="kolom">
		{#each jenis as j (j)}
			<Isian
				label={LABEL_BIAYA[j]}
				name="biaya-{j}"
				inputmode="decimal"
				opsional
				petunjuk={dibaca(biaya[j])}
				bind:value={biaya[j]}
				galat={errors[`biaya.${j}`]}
			/>
		{/each}
		{#if biaya.LAINNYA}
			<Isian
				label="Keterangan biaya lainnya"
				name="keterangan-biaya"
				opsional
				bind:value={keterangan}
			/>
		{/if}
	</div>
	{#if total !== null}<p>Total biaya {rupiah(dariSen(total))}</p>{/if}
	<label class="centang">
		<input
			type="checkbox"
			checked={manual}
			onchange={(event) => onmanual(event.currentTarget.checked)}
		/>
		Bagi biaya secara manual
	</label>
	{#if manual && sisa !== null}
		<p data-testid="sisa-biaya" aria-live="polite">Sisa belum dibagi {rupiah(dariSen(sisa))}</p>
	{/if}
	{#if errors.biaya}<p class="galat">{errors.biaya}</p>{/if}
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

	.galat {
		color: var(--bahaya);
	}
</style>
