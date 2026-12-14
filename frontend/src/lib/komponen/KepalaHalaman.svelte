<script lang="ts">
	import { ke } from '#lib/alamat.ts';
	import type { Snippet } from 'svelte';

	type Props = {
		judul: string;
		uraian?: string;
		/** Halaman induk, untuk halaman rincian. */
		induk?: { href: string; label: string };
		lencana?: { teks: string; nada: 'baik' | 'peringatan' | 'buruk' | 'netral' };
		/** Tombol utama halaman, di kanan judul. */
		aksi?: Snippet;
	};

	let { judul, uraian, induk, lencana, aksi }: Props = $props();
</script>

{#if induk}
	<p class="remah tak-cetak">
		<a href={ke(induk.href)}>{induk.label}</a> <span aria-hidden="true">/</span>
	</p>
{/if}
<div class="kepala">
	<div class="teks">
		<div class="baris-judul">
			<h1>{judul}</h1>
			{#if lencana}<span class="lencana {lencana.nada}">{lencana.teks}</span>{/if}
		</div>
		{#if uraian}<p>{uraian}</p>{/if}
	</div>
	{#if aksi}<div class="aksi tak-cetak">{@render aksi()}</div>{/if}
</div>

<style>
	.remah {
		display: flex;
		gap: 0.5rem;
		margin: 0 0 0.25rem;
		color: var(--teks-redup);
	}

	.kepala {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		justify-content: space-between;
		gap: 0.75rem 1.5rem;
		margin-bottom: 1.25rem;
	}

	.teks {
		min-width: 0;
		max-width: 46rem;
	}

	.baris-judul {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.75rem;
	}

	h1 {
		margin: 0;
		overflow-wrap: anywhere;
	}

	p {
		margin: 0.25rem 0 0;
		color: var(--teks-redup);
	}

	.aksi {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
</style>
