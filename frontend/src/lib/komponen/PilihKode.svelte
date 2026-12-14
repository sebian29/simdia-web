<!-- Pemilih kode barang: cari, lalu pilih satu dari tombol radio. -->
<script lang="ts">
	import { ambil, api, GalatApi } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';

	type KodeBarang = components['schemas']['KodeBarang'];
	type Props = { terpilih: KodeBarang | null; galat?: string };

	let { terpilih = $bindable(), galat }: Props = $props();

	const id = $props.id();
	let cari = $state('');
	/** null selama belum ada jawaban untuk `cari` yang sekarang. */
	let hasil = $state.raw<KodeBarang[] | null>(null);
	let pesanGalat = $state('');
	let ulang = $state(0);

	$effect(() => {
		const kata = cari.trim();
		void ulang;
		hasil = null;
		pesanGalat = '';
		let usang = false;
		// Jeda singkat supaya tidak meminta tiap ketikan.
		const tunda = setTimeout(
			async () => {
				try {
					const temuan = await ambil(
						api.GET('/api/kode-barang', {
							params: { query: { untukBarang: true, cari: kata || undefined } }
						})
					);
					if (!usang) hasil = temuan;
				} catch (sebab) {
					if (!(sebab instanceof GalatApi)) throw sebab;
					if (!usang) pesanGalat = `Kodefikasi gagal dimuat: ${sebab.message}`;
				}
			},
			kata ? 200 : 0
		);
		return () => {
			usang = true;
			clearTimeout(tunda);
		};
	});
</script>

<fieldset>
	<legend>Kode barang</legend>
	<label for={id}>Cari kode atau nama kode</label>
	<input
		{id}
		type="search"
		bind:value={cari}
		onkeydown={(e) => e.key === 'Enter' && e.preventDefault()}
		aria-invalid={galat ? 'true' : undefined}
		aria-describedby={galat ? `${id}-galat` : undefined}
	/>

	{#if pesanGalat}
		<p class="galat" role="alert">{pesanGalat}</p>
		<button type="button" onclick={() => ulang++}>Coba lagi</button>
	{:else if !hasil}
		<p role="status">Memuat kode...</p>
	{:else if !hasil.length}
		<p role="status">
			{cari.trim()
				? 'Tidak ada kode yang cocok.'
				: 'Tidak ada kode yang bisa dipilih: cabang 1.1.7 Persediaan belum ada atau nonaktif, atau belum punya kode tingkat 7. Hubungi administrator kodefikasi.'}
		</p>
	{:else}
		<p class="jumlah" role="status">
			{hasil.length === 100
				? '100 kode pertama, ketik untuk mempersempit.'
				: `${hasil.length} kode bisa dipilih.`}
		</p>
		<div class="daftar">
			{#each hasil as k (k.id)}
				<label>
					<input
						type="radio"
						name="{id}-kode"
						checked={terpilih?.id === k.id}
						onchange={() => (terpilih = k)}
					/>
					<span><span class="kode">{k.kode}</span> {k.nama}</span>
				</label>
			{/each}
		</div>
	{/if}

	<p>{terpilih ? `Dipilih: ${terpilih.kode} ${terpilih.nama}` : 'Belum dipilih.'}</p>
	{#if galat}<p id="{id}-galat" class="galat" role="alert">{galat}</p>{/if}
</fieldset>

<style>
	fieldset {
		min-width: 0;
		margin: 0 0 1rem;
		border: 1px solid var(--garis);
	}

	input[type='search'] {
		width: 100%;
	}

	input[aria-invalid='true'] {
		border: 2px solid var(--bahaya);
	}

	/* Daftar digulung di dalam dialog, isian lain tetap terjangkau. */
	.daftar {
		max-height: 15rem;
		overflow-y: auto;
		border: 1px solid var(--garis);
		border-radius: var(--radius);
	}

	.daftar label {
		display: flex;
		align-items: center;
		gap: 0.625rem;
		min-height: 44px;
		padding: 0.25rem 0.75rem;
		cursor: pointer;
	}

	.daftar label + label {
		border-top: 1px solid var(--garis);
	}

	.daftar label:hover,
	.daftar label:has(:checked) {
		background: var(--utama-latar);
	}

	.daftar input {
		flex: none;
	}

	.kode {
		font-size: 0.8125rem;
		color: var(--teks-redup);
		font-variant-numeric: tabular-nums;
	}

	.jumlah {
		margin: 0.5rem 0;
		font-size: 0.875rem;
		color: var(--teks-redup);
	}

	.galat {
		color: var(--bahaya);
	}
</style>
