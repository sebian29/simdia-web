<script lang="ts">
	import { identitas } from '#lib/identitas.svelte.ts';
	import LogoSitus from '#lib/komponen/LogoSitus.svelte';
	import TombolTema from '#lib/komponen/TombolTema.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	let latar = $derived(identitas.isi?.latarMasuk);
	let wilayah = $derived(
		[identitas.isi?.kabupatenKota, identitas.isi?.provinsi].filter(Boolean).join(', ')
	);
</script>

<div class="belah-masuk">
	<section class="kenalan" class:bergambar={latar} style:background-image={latar && `url("${latar}")`}>
		<div class="isi">
			<LogoSitus ukuran="4rem" />
			<p class="nama">{identitas.nama}</p>
			{#if identitas.isi?.keterangan}<p class="keterangan">{identitas.isi.keterangan}</p>{/if}
			{#if wilayah}<p class="wilayah">{wilayah}</p>{/if}
		</div>
	</section>

	<main>
		<div class="pojok"><TombolTema /></div>
		<div class="formulir">
			{@render children()}
		</div>
	</main>
</div>

<style>
	/* Panel identitas dua pertiga, formulir sepertiga. */
	.belah-masuk {
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(22rem, 1fr);
		min-height: 100vh;
	}

	.kenalan {
		display: flex;
		flex-direction: column;
		justify-content: flex-end;
		padding: clamp(1.5rem, 5vw, 4rem);
		color: #fff;
		background-color: #0b3b2e;
		background-position: center;
		background-size: cover;
	}

	/* Lapisan gelap merata supaya teks tetap terbaca di atas gambar apa pun. */
	.bergambar {
		background-blend-mode: multiply;
		background-color: #4a5a55;
	}

	.isi {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		max-width: 34rem;
		text-shadow: 0 1px 2px rgb(0 0 0 / 0.6);
	}

	.nama {
		margin: 1rem 0 0.5rem;
		font-size: clamp(1.75rem, 3.5vw, 2.75rem);
		font-weight: 700;
		line-height: 1.15;
		overflow-wrap: anywhere;
	}

	.keterangan {
		margin: 0;
		font-size: 1.0625rem;
		line-height: 1.6;
	}

	.wilayah {
		margin: 1.25rem 0 0;
		font-weight: 600;
	}

	main {
		position: relative;
		display: flex;
		flex-direction: column;
		justify-content: center;
		padding: 4rem 1.5rem 2rem;
		background: var(--permukaan);
	}

	.pojok {
		position: absolute;
		top: 0.75rem;
		right: 0.75rem;
	}

	.formulir {
		width: 100%;
		max-width: 22rem;
		margin: 0 auto;
	}

	@media (max-width: 56rem) {
		.belah-masuk {
			grid-template-columns: minmax(0, 1fr);
			grid-template-rows: auto 1fr;
		}

		.kenalan {
			padding: 1.5rem;
		}

		.nama {
			margin-top: 0.75rem;
		}

		.keterangan {
			font-size: 0.9375rem;
		}

		.wilayah {
			margin-top: 0.75rem;
		}

		main {
			justify-content: flex-start;
			padding-top: 3.5rem;
		}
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
