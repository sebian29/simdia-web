<script lang="ts">
	import type { Snippet } from 'svelte';
	import { afterNavigate } from '$app/navigation';

	type Props = {
		/** Nama tombol untuk pembaca layar. */
		label: string;
		/** Tombol bundar tanpa bingkai, untuk foto. */
		bundar?: boolean;
		/** Isi tombol pembuka. */
		tombol: Snippet;
		/** Isi panel; panggil `tutup` setelah memilih. */
		children: Snippet<[() => void]>;
	};

	let { label, bundar = false, tombol, children }: Props = $props();

	const id = $props.id();
	let terbuka = $state(false);
	let akar = $state<HTMLDivElement>();
	let pembuka = $state<HTMLButtonElement>();

	const tutup = () => (terbuka = false);

	function diLuar(event: Event) {
		if (terbuka && !akar?.contains(event.target as Node)) tutup();
	}

	function escape(event: KeyboardEvent) {
		if (event.key !== 'Escape' || !terbuka) return;
		tutup();
		pembuka?.focus();
	}

	afterNavigate(tutup);
</script>

<svelte:window onpointerdown={diLuar} onfocusin={diLuar} onkeydown={escape} />

<div class="menu tak-cetak" bind:this={akar}>
	<button
		bind:this={pembuka}
		type="button"
		class:bundar
		aria-label={label}
		aria-expanded={terbuka}
		aria-controls={id}
		onclick={() => (terbuka = !terbuka)}
	>
		{@render tombol()}
	</button>
	{#if terbuka}
		<div {id} class="panel" role="group" aria-label={label}>
			{@render children(tutup)}
		</div>
	{/if}
</div>

<style>
	.menu {
		position: relative;
	}

	.bundar {
		width: 2.75rem;
		min-height: 2.75rem;
		padding: 0;
		background: transparent;
		border-color: transparent;
		border-radius: 50%;
	}

	.panel {
		position: absolute;
		top: calc(100% + 0.375rem);
		right: 0;
		z-index: 5;
		display: flex;
		flex-direction: column;
		gap: 0.125rem;
		min-width: 13rem;
		padding: 0.375rem;
		color: var(--teks);
		background: var(--permukaan);
		border: 1px solid var(--garis);
		border-radius: var(--radius-kartu);
		box-shadow: 0 10px 30px rgb(0 0 0 / 0.18);
	}

	.panel :global(a.butir),
	.panel :global(button.butir) {
		display: flex;
		align-items: center;
		justify-content: flex-start;
		gap: 0.625rem;
		width: 100%;
		min-height: 2.5rem;
		padding: 0 0.625rem;
		font-weight: 500;
		color: var(--teks);
		text-decoration: none;
		background: transparent;
		border: 0;
		border-radius: var(--radius);
	}

	.panel :global(a.butir:hover),
	.panel :global(button.butir:hover) {
		background: var(--utama-latar);
	}
</style>
