<script lang="ts">
	type Props = {
		/** Nama tabel, untuk label pembaca layar. */
		judul: string;
		halaman: number;
		jumlahHalaman: number;
		total: number;
		ukuran: number;
		onhalaman: (halaman: number) => void;
		onukuran: (ukuran: number) => void;
		pilihanUkuran?: number[];
	};

	let {
		judul,
		halaman,
		jumlahHalaman,
		total,
		ukuran,
		onhalaman,
		onukuran,
		pilihanUkuran = [10, 20, 50, 100]
	}: Props = $props();

	// Satu halaman yang sudah muat: cukup jumlahnya, tanpa tombol yang tidak bisa dipakai.
	let ringkas = $derived(jumlahHalaman === 1 && total <= Math.min(...pilihanUkuran));

	function ke(tujuan: number) {
		if (tujuan >= 1 && tujuan <= jumlahHalaman) onhalaman(tujuan);
	}
</script>

<nav class="tak-cetak" aria-label="Halaman {judul}">
	{#if ringkas}
		<span>{total} baris</span>
	{:else}
		<label>
			Baris per halaman
			<select
				aria-label="Baris per halaman {judul}"
				value={ukuran}
				onchange={(e) => onukuran(Number(e.currentTarget.value))}
			>
				{#each pilihanUkuran as n (n)}<option value={n}>{n}</option>{/each}
			</select>
		</label>
		<span>Halaman {halaman} dari {jumlahHalaman} ({total} baris)</span>
		<div>
			<button type="button" aria-disabled={halaman <= 1} onclick={() => ke(halaman - 1)}>
				Sebelumnya
			</button>
			<button
				type="button"
				aria-disabled={halaman >= jumlahHalaman}
				onclick={() => ke(halaman + 1)}
			>
				Berikutnya
			</button>
		</div>
	{/if}
</nav>

<style>
	nav {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		margin-top: 0.75rem;
		color: var(--teks-redup);
	}

	label {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	div {
		display: flex;
		gap: 0.5rem;
	}
</style>
