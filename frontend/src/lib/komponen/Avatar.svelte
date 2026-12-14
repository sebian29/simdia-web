<script lang="ts">
	type Props = { nama: string; foto?: string | null; ukuran?: number };

	let { nama, foto = null, ukuran = 36 }: Props = $props();

	let inisial = $derived(
		nama
			.split(' ')
			.slice(-2)
			.map((k) => k[0])
			.join('')
			.toUpperCase()
	);
</script>

{#if foto}
	<img src={foto} alt="" width={ukuran} height={ukuran} />
{:else}
	<span style:width="{ukuran}px" style:height="{ukuran}px" style:font-size="{ukuran / 2.8}px" aria-hidden="true">
		{inisial}
	</span>
{/if}

<style>
	img,
	span {
		flex: none;
		border-radius: 50%;
	}

	img {
		object-fit: cover;
	}

	span {
		display: inline-grid;
		place-items: center;
		font-weight: 700;
		color: var(--atas-utama);
		background: var(--utama);
	}
</style>
