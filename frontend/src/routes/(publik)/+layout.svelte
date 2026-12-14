<script lang="ts">
	import Ikon from '#lib/komponen/Ikon.svelte';
	import TombolTema from '#lib/komponen/TombolTema.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<div class="pojok"><TombolTema /></div>

<main>
	<span class="logo" aria-hidden="true"><Ikon nama="barang" /></span>
	<p class="nama">SIMDIA<small>Sistem Informasi Persediaan Barang</small></p>
	<div class="kartu">
		{@render children()}
	</div>
</main>

<style>
	.pojok {
		position: absolute;
		top: 0.75rem;
		right: 0.75rem;
	}

	.logo {
		display: grid;
		place-items: center;
		align-self: center;
		width: 3rem;
		height: 3rem;
		margin-bottom: 0.75rem;
		color: var(--atas-utama);
		background: var(--utama);
		border-radius: var(--radius-kartu);
	}

	main {
		display: flex;
		flex-direction: column;
		justify-content: center;
		max-width: 28rem;
		min-height: 100vh;
		margin: 0 auto;
		padding: 2rem 1rem;
	}

	.nama {
		margin: 0 0 1rem;
		font-size: 1.5rem;
		font-weight: 700;
		text-align: center;
		color: var(--teks);
	}

	.nama small {
		display: block;
		font-size: 0.875rem;
		font-weight: 400;
		color: var(--teks-redup);
	}

	.kartu {
		padding: 1.75rem;
	}

	main :global(h1) {
		margin-top: 0;
		font-size: 1.25rem;
	}

	main :global(button[type='submit']) {
		width: 100%;
		font-weight: 600;
		color: var(--atas-utama);
		background: var(--utama);
		border-color: var(--utama);
	}

	main :global(button[type='submit']:hover:not(:disabled)) {
		background: var(--utama-gelap);
	}

	main :global(button[type='submit']:disabled) {
		color: var(--teks-redup);
		background: var(--garis);
		border-color: var(--garis-kuat);
		cursor: progress;
	}

	main :global(button.sekunder) {
		color: var(--utama);
		background: var(--permukaan);
	}

	main :global([role='alert']) {
		color: var(--bahaya);
		font-weight: 600;
	}

	/* Wilayah live tetap ada di halaman agar isinya diumumkan saat berubah. */
	main :global([role='alert']:empty),
	main :global([role='status']:empty) {
		margin: 0;
	}
</style>
