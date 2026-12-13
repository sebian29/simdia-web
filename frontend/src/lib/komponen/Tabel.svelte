<script module lang="ts">
	export type Kolom<T> = { judul: string; isi: (baris: T) => string };
</script>

<script lang="ts" generics="T extends { id: string }">
	import type { Snippet } from 'svelte';
	import { UKURAN_HALAMAN } from '#lib/daftar.svelte.ts';

	type Props = {
		/** Nama tabel untuk pembaca layar. */
		judul: string;
		kolom: Kolom<T>[];
		/** null selama belum ada data. */
		data: T[] | null;
		total: number;
		/** Mulai dari 1. */
		halaman: number;
		onhalaman: (halaman: number) => void;
		memuat?: boolean;
		/** Bila terisi, menggantikan tabel. */
		galat?: string;
		onulang?: () => void;
		kosong?: string;
		/** Tombol per baris, di kolom terakhir. */
		aksi?: Snippet<[T]>;
	};

	let {
		judul,
		kolom,
		data,
		total,
		halaman,
		onhalaman,
		memuat = false,
		galat = '',
		onulang,
		kosong = 'Belum ada data',
		aksi
	}: Props = $props();

	let jumlahHalaman = $derived(Math.max(1, Math.ceil(total / UKURAN_HALAMAN)));

	function ke(tujuan: number) {
		if (tujuan >= 1 && tujuan <= jumlahHalaman) onhalaman(tujuan);
	}
</script>

<p role="status">{memuat || (data === null && !galat) ? 'Memuat data...' : ''}</p>

{#if galat}
	<p role="alert">{galat}</p>
	{#if onulang}<button type="button" onclick={onulang}>Coba lagi</button>{/if}
{:else if data?.length === 0}
	<p>{kosong}</p>
{:else if data}
	<!-- Bisa difokus supaya tabel lebar dapat digeser dengan papan ketik. -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div class="gulung" role="region" aria-label={judul} tabindex="0">
		<table aria-label={judul} aria-busy={memuat}>
			<thead>
				<tr>
					{#each kolom as k (k.judul)}
						<th scope="col">{k.judul}</th>
					{/each}
					{#if aksi}<th scope="col">Tindakan</th>{/if}
				</tr>
			</thead>
			<tbody>
				{#each data as baris (baris.id)}
					<tr>
						{#each kolom as k (k.judul)}
							<td>{k.isi(baris)}</td>
						{/each}
						{#if aksi}<td><div class="aksi">{@render aksi(baris)}</div></td>{/if}
					</tr>
				{/each}
			</tbody>
		</table>
	</div>

	{#if total > UKURAN_HALAMAN}
		<nav aria-label="Halaman {judul}">
			<button type="button" aria-disabled={halaman <= 1} onclick={() => ke(halaman - 1)}>
				Sebelumnya
			</button>
			<span>Halaman {halaman} dari {jumlahHalaman} ({total} baris)</span>
			<button type="button" aria-disabled={halaman >= jumlahHalaman} onclick={() => ke(halaman + 1)}>
				Berikutnya
			</button>
		</nav>
	{/if}
{/if}

<style>
	.gulung {
		overflow-x: auto;
	}

	table {
		width: 100%;
		border-collapse: collapse;
	}

	th,
	td {
		padding: 0.5rem 0.75rem;
		text-align: left;
		vertical-align: top;
		border-bottom: 1px solid #c4c4c4;
	}

	th {
		background: #f2f2f2;
		white-space: nowrap;
	}

	/* Tombol menumpuk bila kolomnya sempit, supaya tabel tidak makin lebar. */
	.aksi {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}

	.aksi :global(button) {
		white-space: nowrap;
	}

	nav {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.75rem;
		margin-top: 0.75rem;
	}
</style>
