<script lang="ts">
	import { identitas } from '#lib/identitas.svelte.ts';
	import { ke } from '#lib/alamat.ts';
	import Ikon from '#lib/komponen/Ikon.svelte';
	import { INFO_LAPORAN, JUDUL_LAPORAN, type JenisLaporan } from '#lib/laporan.ts';
	import KepalaHalaman from '#lib/komponen/KepalaHalaman.svelte';

	const semua = Object.keys(INFO_LAPORAN) as JenisLaporan[];
	const grup = [...new Set(semua.map((j) => INFO_LAPORAN[j].grup))];
</script>

<svelte:head><title>Laporan - {identitas.nama}</title></svelte:head>

<KepalaHalaman judul="Laporan" uraian="Pilih laporan. Unit dan periode diatur di halaman berikutnya." />

{#each grup as g (g)}
	<h2>{g}</h2>
	<ul>
		{#each semua.filter((j) => INFO_LAPORAN[j].grup === g) as jenis (jenis)}
			<li>
				<a href={ke(`/laporan/${jenis}`)} aria-labelledby="j-{jenis}" aria-describedby="u-{jenis}">
					<span class="ikon"><Ikon nama="laporan" /></span>
					<span>
						<strong id="j-{jenis}">{JUDUL_LAPORAN[jenis]}</strong>
						<small id="u-{jenis}">{INFO_LAPORAN[jenis].uraian}</small>
					</span>
				</a>
			</li>
		{/each}
	</ul>
{/each}

<style>
	h2 {
		margin: 1.5rem 0 0.75rem;
		font-size: 0.75rem;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--teks-redup);
	}

	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(19rem, 100%), 1fr));
		gap: 1rem;
		max-width: 68rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: flex;
	}

	a {
		display: flex;
		flex: 1;
		gap: 0.875rem;
		padding: 1.125rem;
		color: var(--teks);
		text-decoration: none;
		background: var(--permukaan);
		border: 1px solid var(--garis);
		border-radius: var(--radius-kartu);
		box-shadow: var(--bayang);
		transition:
			border-color 150ms,
			transform 150ms;
	}

	a:hover {
		border-color: var(--utama);
		transform: translateY(-2px);
	}

	.ikon {
		display: grid;
		flex: none;
		place-items: center;
		width: 2.75rem;
		height: 2.75rem;
		color: var(--utama);
		background: var(--utama-latar);
		border-radius: var(--radius);
	}

	small {
		display: block;
		margin-top: 0.25rem;
		font-size: 0.8125rem;
		color: var(--teks-redup);
	}
</style>
