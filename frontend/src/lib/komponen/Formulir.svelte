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
		/** Ringkasan atau tombol tambahan di bilah tombol. */
		kaki?: Snippet;
		/** Bilah tombol menempel di bawah layar, untuk formulir panjang. */
		lengket?: boolean;
	};

	let {
		periksa = () => ({}),
		onkirim,
		tombol = 'Simpan',
		onbatal,
		children,
		kaki,
		lengket = false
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
	<div class="tombol" class:lengket>
		{#if kaki}<div class="kaki">{@render kaki()}</div>{/if}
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

	.kaki {
		display: flex;
		flex: 1 1 9rem;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.25rem 1.5rem;
		min-width: 0;
	}

	.lengket {
		position: sticky;
		z-index: 5;
		bottom: 0;
		align-items: center;
		padding: 0.75rem 1rem;
		background: var(--permukaan);
		border: 1px solid var(--garis);
		border-radius: var(--radius-kartu);
		box-shadow: 0 -4px 16px rgb(0 0 0 / 0.08);
	}

	/* Isian yang difokus tidak boleh tertutup bilah tombol yang menempel. */
	:global(form:has(.lengket) :is(input, select, textarea)) {
		scroll-margin-bottom: 8rem;
	}
</style>
