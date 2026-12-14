<script lang="ts">
	type Props = {
		/** Baris judul format. */
		judul: string[];
		/** Label ke isi; `Pemerintah daerah` menjadi kop di atas judul. */
		kepala: Record<string, string>;
		logo?: string | null;
	};

	let { judul, kepala, logo }: Props = $props();

	let rincian = $derived(Object.entries(kepala).filter(([label]) => label !== 'Pemerintah daerah'));
</script>

<header>
	{#if kepala['Pemerintah daerah']}
		<div class="kop">
			{#if logo}<img src={logo} alt="Logo laporan" width="64" height="64" />{/if}
			<p>{kepala['Pemerintah daerah']}</p>
		</div>
	{/if}
	<h2>
		{#each judul as baris, i (i)}<span>{baris}</span>{/each}
	</h2>
	<dl>
		{#each rincian as [label, isi] (label)}
			<dt>{label}</dt>
			<dd>{isi}</dd>
		{/each}
	</dl>
</header>

<style>
	.kop {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.75rem;
		font-weight: 600;
		text-transform: uppercase;
		text-align: center;
	}

	.kop p {
		margin: 0;
	}

	img {
		width: 4rem;
		height: 4rem;
		object-fit: contain;
	}

	h2 {
		margin: 0.5rem 0 1rem;
		text-align: center;
		font-size: 1.125rem;
	}

	h2 span {
		display: block;
	}

	dl {
		display: grid;
		grid-template-columns: max-content minmax(0, 1fr);
		gap: 0.125rem 1rem;
		margin: 0 0 1rem;
	}

	dt {
		font-weight: 600;
	}

	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}
</style>
