<script lang="ts">
	import type { Snippet } from 'svelte';
	import Ikon from './Ikon.svelte';

	type Props = {
		judul: string;
		terbuka: boolean;
		/** Diminta menutup (Escape atau tombol Tutup); pemanggil yang mengubah `terbuka`. */
		ontutup: () => void;
		/** Untuk isi bertabel atau berkolom. */
		besar?: boolean;
		/** Hanya dirender selama terbuka, jadi isinya selalu mulai dari keadaan baru. */
		children: Snippet;
	};

	let { judul, terbuka, ontutup, besar = false, children }: Props = $props();

	const id = $props.id();
	let dialog: HTMLDialogElement;
	let pembuka: HTMLElement | null = null;

	$effect(() => {
		if (terbuka && !dialog.open) {
			pembuka = document.activeElement as HTMLElement | null;
			dialog.showModal();
			// `data-fokus` dipakai isi yang panjang, supaya dialog tidak terbuka di tengah gulungan.
			(
				dialog.querySelector<HTMLElement>('.isi [data-fokus]') ??
				dialog.querySelector<HTMLElement>('.isi :is(input, select, textarea, button)')
			)?.focus();
		} else if (!terbuka && pembuka) {
			dialog.close();
			// Pembuka bisa sudah hilang, misalnya tombol di baris yang statusnya berubah.
			(pembuka.isConnected ? pembuka : document.querySelector('main'))?.focus();
			pembuka = null;
		}
	});

	/** `showModal` masih membiarkan Tab keluar ke bilah browser, jadi fokus diputar sendiri. */
	function putarFokus(event: KeyboardEvent) {
		if (event.key !== 'Tab') return;
		const fokus = dialog.querySelectorAll<HTMLElement>(
			'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]'
		);
		const [asal, tujuan] = event.shiftKey
			? [fokus[0], fokus[fokus.length - 1]]
			: [fokus[fokus.length - 1], fokus[0]];
		if (document.activeElement !== asal) return;
		event.preventDefault();
		tujuan.focus();
	}
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<dialog
	bind:this={dialog}
	class:besar
	aria-labelledby="{id}-judul"
	onkeydown={putarFokus}
	oncancel={(event) => {
		event.preventDefault();
		ontutup();
	}}
	onclose={() => {
		// Browser boleh menutup paksa setelah Escape berulang.
		if (terbuka && !dialog.open) ontutup();
	}}
>
	{#if terbuka}
		<header>
			<h2 id="{id}-judul">{judul}</h2>
			<button type="button" class="tutup" aria-label="Tutup" title="Tutup" onclick={ontutup}>
				<Ikon nama="tutup" />
			</button>
		</header>
		<div class="isi">{@render children()}</div>
	{/if}
</dialog>

<style>
	dialog {
		width: min(32rem, calc(100vw - 2rem));
		max-height: calc(100vh - 2rem);
		padding: 1rem;
		color: var(--teks);
		background: var(--permukaan);
		border: 1px solid var(--garis);
		border-radius: var(--radius-kartu);
		overflow-y: auto;
	}

	dialog.besar {
		width: min(68rem, calc(100vw - 2rem));
		padding: 1.5rem;
	}

	/* Di ponsel dialog lebar memakai seluruh layar. */
	@media (max-width: 40rem) {
		dialog.besar {
			width: 100vw;
			max-width: 100vw;
			height: 100dvh;
			max-height: 100dvh;
			padding: 1rem;
			border-radius: 0;
		}
	}

	dialog::backdrop {
		background: rgb(0 0 0 / 0.5);
	}

	header {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 1rem;
	}

	.tutup {
		flex: none;
		min-width: 2.5rem;
		padding: 0;
		background: transparent;
		border-color: transparent;
	}

	h2 {
		margin: 0 0 1rem;
		font-size: 1.25rem;
		overflow-wrap: anywhere;
	}
</style>
