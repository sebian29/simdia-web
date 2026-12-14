<!-- Deretan tab penyaring: tombol biasa dengan keadaan tertekan, jadi cukup Tab dan Enter. -->
<script lang="ts">
	type Props = {
		label: string;
		pilihan: { nilai: string; teks: string; jumlah: number }[];
		nilai: string;
	};

	let { label, pilihan, nilai = $bindable() }: Props = $props();
</script>

<div class="tab" role="group" aria-label={label}>
	{#each pilihan as p (p.nilai)}
		<button type="button" aria-pressed={nilai === p.nilai} onclick={() => (nilai = p.nilai)}>
			{p.teks} <span class="jumlah">{p.jumlah}</span>
		</button>
	{/each}
</div>

<style>
	.tab {
		display: flex;
		overflow-x: auto;
		margin-bottom: 1rem;
		border-bottom: 1px solid var(--garis);
	}

	button {
		flex: none;
		min-height: 2.75rem;
		color: var(--teks-redup);
		background: transparent;
		border: 0;
		border-bottom: 2px solid transparent;
		border-radius: 0;
	}

	button[aria-pressed='true'] {
		font-weight: 600;
		color: var(--utama);
		border-bottom-color: var(--utama);
	}

	.jumlah {
		padding: 0 0.4375rem;
		font-size: 0.75rem;
		color: var(--teks-redup);
		background: var(--permukaan-redup);
		border-radius: 0.375rem;
	}
</style>
