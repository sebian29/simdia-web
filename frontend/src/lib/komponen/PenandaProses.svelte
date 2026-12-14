<!-- Penanda di bilah atas: proses ekspor/impor tetap terlihat saat pindah halaman. -->
<script lang="ts">
	import { ke } from '#lib/alamat.ts';
	import { pekerjaan } from '#lib/pekerjaan.svelte.ts';

	let persen = $derived.by(() => {
		const jalan = pekerjaan.berjalan;
		const total = jalan.reduce((a, p) => a + p.total, 0);
		return total ? Math.round((jalan.reduce((a, p) => a + p.diproses, 0) / total) * 100) : 0;
	});
	let teks = $derived(
		pekerjaan.berjalan.length
			? `Proses data ${persen}%`
			: pekerjaan.belumDilihat
				? 'Proses data selesai'
				: ''
	);
</script>

{#if teks}
	<a class="penanda" href={ke('/data')}>
		<span>{teks}</span>
		{#if pekerjaan.berjalan.length}
			<progress max="100" value={persen} aria-label="Kemajuan proses data"></progress>
		{/if}
	</a>
{/if}
<!-- Diumumkan hanya saat mulai dan selesai, bukan tiap persen. -->
<span class="tersembunyi" aria-live="polite">
	{pekerjaan.berjalan.length ? 'Proses data berjalan' : teks}
</span>

<style>
	.tersembunyi {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	.penanda {
		display: grid;
		align-content: center;
		gap: 0.125rem;
		min-height: 2.75rem;
		padding: 0 0.75rem;
		font-size: 0.8125rem;
		font-weight: 600;
		text-decoration: none;
		white-space: nowrap;
		background: var(--utama-latar);
		border-radius: var(--radius);
		font-variant-numeric: tabular-nums;
	}

	progress {
		width: 100%;
		height: 0.375rem;
		accent-color: var(--utama);
	}

	@media (max-width: 30rem) {
		.penanda {
			padding: 0 0.5rem;
			font-size: 0.75rem;
		}
	}
</style>
