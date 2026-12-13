<script lang="ts">
	type Props = {
		judul: string;
		/** Label ke isi; `Pemerintah daerah` menjadi kop di atas judul. */
		kepala: Record<string, string>;
	};

	let { judul, kepala }: Props = $props();

	let rincian = $derived(Object.entries(kepala).filter(([label]) => label !== 'Pemerintah daerah'));
</script>

<header>
	<p class="pemda">{kepala['Pemerintah daerah']}</p>
	<h2>{judul}</h2>
	<dl>
		{#each rincian as [label, isi] (label)}
			<dt>{label}</dt>
			<dd>{isi}</dd>
		{/each}
	</dl>
</header>

<style>
	.pemda {
		margin: 0;
		text-align: center;
		font-weight: 600;
		text-transform: uppercase;
	}

	h2 {
		margin: 0.25rem 0 1rem;
		text-align: center;
		font-size: 1.25rem;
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
