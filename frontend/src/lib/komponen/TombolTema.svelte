<script lang="ts">
	import { tema } from '#lib/tema.svelte.ts';
	import Ikon from './Ikon.svelte';

	let label = $derived(tema.nilai === 'gelap' ? 'Ganti ke tema terang' : 'Ganti ke tema gelap');
</script>

<button type="button" aria-label={label} title={label} onclick={tema.ganti}>
	<Ikon nama={tema.nilai === 'gelap' ? 'matahari' : 'bulan'} />
</button>

<style>
	button {
		min-width: 2.75rem;
		padding: 0;
		background: transparent;
		border-color: transparent;
	}
</style>
