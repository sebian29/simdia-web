<!-- Tabel bentuk lampiran: judul kolom bertingkat, baris nomor kolom, isi, dan total. -->
<script lang="ts">
	import type { components } from '#lib/api/schema.d.ts';
	import { gabungGrup } from '#lib/ekspor.ts';
	import { tulisSel } from '#lib/laporan.ts';

	type Props = {
		nama: string;
		bagian: components['schemas']['BagianLaporan'];
		/** Nomor baris yang tampil di layar; cetak selalu memuat semuanya. */
		terlihat?: Set<number>;
	};

	let { nama, bagian, terlihat }: Props = $props();

	let kolom = $derived(bagian.kolom);
	let kepala = $derived(gabungGrup(kolom.map((k) => k.grup ?? '')));
	let bertingkat = $derived(kolom.some((k) => k.grup));
	const angka = (i: number) => kolom[i].jenis !== 'teks';
	const tingkat = (n: number) => bagian.tingkatBaris?.[n];
	/** Baris yang punya turunan, yaitu baris berikutnya lebih dalam. */
	const induk = (n: number) => (tingkat(n + 1) ?? 0) > (tingkat(n) ?? Infinity);
</script>

<!-- Bisa difokus supaya tabel lebar dapat digeser dengan papan ketik. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="gulung" role="region" aria-label="Tabel {nama}" tabindex="0">
	<table aria-label={nama}>
		<thead>
			<tr>
				{#each kepala as k (k.mulai)}
					{#if k.grup}
						<th scope="colgroup" colspan={k.lebar}>{k.grup}</th>
					{:else}
						<th scope="col" rowspan={bertingkat ? 2 : 1}>{kolom[k.mulai].judul}</th>
					{/if}
				{/each}
			</tr>
			{#if bertingkat}
				<tr>
					{#each kolom as k, i (i)}
						{#if k.grup}<th scope="col">{k.judul}</th>{/if}
					{/each}
				</tr>
			{/if}
			<tr class="nomor" aria-hidden="true">
				{#each kolom as _, i (i)}<td>({i + 1})</td>{/each}
			</tr>
		</thead>
		<tbody>
			{#each bagian.baris as sel, n (n)}
				<tr
					class:luar={terlihat && !terlihat.has(n)}
					class:induk={induk(n)}
					data-tingkat={tingkat(n)}
				>
					{#each sel as s, i (i)}
						<td
							class:angka={angka(i)}
							style:padding-left={i === 1 && tingkat(n) ? `${0.5 + tingkat(n)! * 1.25}rem` : null}
						>
							{tulisSel(kolom[i].jenis, s)}
						</td>
					{/each}
				</tr>
			{/each}
		</tbody>
		{#if bagian.total.length}
			<tfoot>
				<tr>
					{#each bagian.total as s, i (i)}
						<td class:angka={angka(i)}>{tulisSel(kolom[i].jenis, s)}</td>
					{/each}
				</tr>
			</tfoot>
		{/if}
	</table>
</div>

<style>
	@media screen {
		tr.luar {
			display: none;
		}

		/* Nama berjenjang butuh lebar tetap, kalau tidak tiap kata turun baris di ponsel. */
		tr[data-tingkat] td:nth-child(2) {
			min-width: 15rem;
		}
	}

	.gulung {
		overflow-x: auto;
	}

	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.875rem;
	}

	th,
	td {
		padding: 0.375rem 0.5rem;
		text-align: left;
		vertical-align: top;
		border: 1px solid var(--garis-kuat);
	}

	th {
		text-align: center;
		vertical-align: middle;
		background: var(--permukaan-redup);
	}

	.nomor td {
		padding-block: 0.125rem;
		font-size: 0.75rem;
		text-align: center;
		color: var(--teks-redup);
	}

	.angka {
		text-align: right;
		font-variant-numeric: tabular-nums;
	}

	td.angka {
		white-space: nowrap;
	}

	tfoot td,
	tr.induk td {
		font-weight: 700;
	}

	tr[data-tingkat='0'] td {
		background: var(--permukaan-redup);
	}

	@media print {
		.gulung {
			overflow: visible;
		}

		table {
			font-size: 7.5pt;
		}

		th,
		td {
			padding: 2pt;
			overflow-wrap: anywhere;
		}

		td.angka {
			white-space: normal;
		}

		tr {
			break-inside: avoid;
		}

		/* Total hanya sekali di akhir, tidak diulang di tiap halaman. */
		tfoot {
			display: table-row-group;
		}
	}
</style>
