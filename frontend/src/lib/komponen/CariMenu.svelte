<script lang="ts">
	import { ke } from '#lib/alamat.ts';
	import { goto } from '$app/navigation';
	import type { MenuItem } from '#lib/menu.ts';
	import Ikon from './Ikon.svelte';

	let { menu }: { menu: MenuItem[] } = $props();

	let dialog = $state<HTMLDialogElement>();
	let kata = $state('');
	let hasil = $derived(
		menu.filter((m) => m.label.toLowerCase().includes(kata.trim().toLowerCase()))
	);

	function buka() {
		if (dialog?.open) return;
		kata = '';
		dialog?.showModal();
	}

	function pintasan(event: KeyboardEvent) {
		if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return;
		event.preventDefault();
		buka();
	}

	function pilihPertama(event: SubmitEvent) {
		event.preventDefault();
		if (!hasil[0]) return;
		dialog?.close();
		goto(ke(hasil[0].href));
	}
</script>

<svelte:window onkeydown={pintasan} />

<button type="button" class="pemicu" onclick={buka}>
	<Ikon nama="cari" /> <span>Cari menu...</span> <kbd aria-hidden="true">Ctrl K</kbd>
</button>

<dialog bind:this={dialog} aria-label="Cari menu">
	<form onsubmit={pilihPertama}>
		<input type="search" aria-label="Nama menu" placeholder="Ketik nama menu" bind:value={kata} />
	</form>
	{#if hasil.length}
		<ul>
			{#each hasil as m (m.href)}
				<li>
					<a href={ke(m.href)} onclick={() => dialog?.close()}><Ikon nama={m.ikon} /> {m.label}</a>
				</li>
			{/each}
		</ul>
	{:else}
		<p role="status">Tidak ada menu yang cocok.</p>
	{/if}
</dialog>

<style>
	.pemicu {
		justify-content: flex-start;
		width: min(20rem, 100%);
		font-weight: 400;
		color: var(--teks-redup);
		background: var(--permukaan-redup);
	}

	kbd {
		margin-left: auto;
		padding: 0 0.375rem;
		font: inherit;
		font-size: 0.75rem;
		background: var(--permukaan);
		border: 1px solid var(--garis);
		border-radius: 0.25rem;
	}

	dialog {
		width: min(28rem, calc(100vw - 2rem));
		margin-top: 12vh;
		padding: 0.75rem;
		color: var(--teks);
		background: var(--permukaan);
		border: 1px solid var(--garis);
		border-radius: var(--radius-kartu);
	}

	dialog::backdrop {
		background: rgb(0 0 0 / 0.5);
	}

	input {
		width: 100%;
	}

	ul {
		max-height: 50vh;
		margin: 0.5rem 0 0;
		padding: 0;
		overflow-y: auto;
		list-style: none;
	}

	a {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-height: 2.75rem;
		padding: 0 0.75rem;
		color: var(--teks);
		text-decoration: none;
		border-radius: var(--radius);
	}

	a:hover,
	a:focus-visible {
		background: var(--utama-latar);
	}

	@media (max-width: 56rem) {
		.pemicu {
			width: auto;
		}

		.pemicu span,
		kbd {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}
	}
</style>
