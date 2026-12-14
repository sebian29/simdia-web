<script lang="ts">
	import type { Snippet } from 'svelte';
	import { siapkanCsrf } from '#lib/auth.svelte.ts';
	import { Formulir } from '#lib/formulir.svelte.ts';

	type Props = {
		/** Pemeriksaan sebelum kirim: isian ke pesan galat, atau null bila sah. */
		periksa?: () => Record<string, string | null>;
		/** Permintaan yang mengubah data; cookie CSRF sudah disiapkan. GalatApi ditampilkan di sini. */
		onkirim: () => Promise<void>;
		tombol?: string;
		onbatal?: () => void;
		/** Isian, menerima galat per isian. */
		children?: Snippet<[Record<string, string>]>;
	};

	let {
		periksa = () => ({}),
		onkirim,
		tombol = 'Simpan',
		onbatal,
		children
	}: Props = $props();

	const formulir = new Formulir();
</script>

<form
	novalidate
	onsubmit={(event) =>
		formulir.kirim(event, periksa(), async () => {
			await siapkanCsrf();
			await onkirim();
		})}
>
	<p role="alert">{formulir.pesan}</p>
	{@render children?.(formulir.errors)}
	<div class="tombol">
		{#if onbatal}<button type="button" onclick={onbatal}>Batal</button>{/if}
		<button type="submit" class="utama" disabled={formulir.mengirim}>{tombol}</button>
	</div>
</form>

<style>
	[role='alert'] {
		color: var(--bahaya);
		font-weight: 600;
	}

	.tombol {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: 0.5rem;
		margin-top: 1rem;
	}
</style>
