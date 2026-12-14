<script module lang="ts">
	export type { Kolom } from '#lib/tabel.ts';
</script>

<script lang="ts" generics="T">
	import { ke } from '#lib/alamat.ts';
	import type { Snippet } from 'svelte';
	import { UKURAN_HALAMAN } from '#lib/daftar.svelte.ts';
	import type { Lembar } from '#lib/ekspor.ts';
	import { pilihan, potong, saringBaris, type Kolom, type Saringan } from '#lib/tabel.ts';
	import Ikon from './Ikon.svelte';
	import MenuEkspor from './MenuEkspor.svelte';
	import Paginasi from './Paginasi.svelte';

	type Props = {
		/** Nama tabel untuk pembaca layar dan berkas ekspor. */
		judul: string;
		kolom: Kolom<T>[];
		/** Seluruh baris; null selama belum ada data. */
		data: T[] | null;
		kunci?: (baris: T, urutan: number) => string | number;
		memuat?: boolean;
		/** Bila terisi, menggantikan tabel. */
		galat?: string;
		onulang?: () => void;
		kosong?: string;
		/** Tombol per baris, di kolom terakhir. */
		aksi?: Snippet<[T]>;
		labelCari?: string;
		cariTambahan?: (baris: T) => string;
		ukuranAwal?: number;
		/** Halaman yang punya kotak pencarian sendiri. */
		tanpaCari?: boolean;
	};

	let {
		judul,
		kolom,
		data,
		kunci = (baris, n) => (baris as { id?: string }).id ?? n,
		memuat = false,
		galat = '',
		onulang,
		kosong = 'Belum ada data',
		aksi,
		labelCari = 'Cari',
		cariTambahan,
		ukuranAwal = UKURAN_HALAMAN,
		tanpaCari = false
	}: Props = $props();

	const awal = (): Saringan => ({ cari: '', pilihan: {}, dari: '', sampai: '' });
	let saringan = $state(awal());
	let halaman = $state(1);
	let dipilihUkuran = $state<number>();
	let ukuran = $derived(dipilihUkuran ?? ukuranAwal);

	let cocok = $derived(saringBaris(data ?? [], kolom, saringan, cariTambahan));
	let tampil = $derived(potong(cocok, halaman, ukuran));
	let disaring = $derived(
		Boolean(
			saringan.cari ||
				saringan.dari ||
				saringan.sampai ||
				Object.values(saringan.pilihan).some(Boolean)
		)
	);
	let adaTanggal = $derived(kolom.some((k) => k.saring === 'tanggal'));
	let bisaDisaring = $derived(kolom.some((k) => k.saring));
	let jumlahSaringan = $derived(
		Object.values(saringan.pilihan).filter(Boolean).length +
			(saringan.dari ? 1 : 0) +
			(saringan.sampai ? 1 : 0)
	);
	let bukaSaringan = $state(false);
	const idSaringan = $props.id();

	const keAwal = () => (halaman = 1);

	const lembar = (): Lembar => ({
		judul,
		kolom: kolom.map((k) => k.judul),
		// Kolom angka di tabel daftar selalu nilai rupiah.
		uang: kolom.map((k) => Boolean(k.angka)),
		baris: cocok.map((b) => kolom.map((k) => (k.angka ? k.angka(b) : k.isi(b))))
	});
</script>

<p role="status">{memuat || (data === null && !galat) ? 'Memuat data...' : ''}</p>

{#if galat}
	<p role="alert">{galat}</p>
	{#if onulang}<button type="button" onclick={onulang}>Coba lagi</button>{/if}
{:else if data?.length === 0}
	<div class="kosong"><p>{kosong}</p></div>
{:else if data}
	<div class="panel">
		<div class="alat tak-cetak" role="search" aria-label="Saring {judul}">
			{#if !tanpaCari}
				<input
					type="search"
					class="cari"
					aria-label={labelCari}
					placeholder={labelCari}
					bind:value={saringan.cari}
					oninput={keAwal}
				/>
			{/if}
			{#if bisaDisaring}
				<button
					type="button"
					aria-expanded={bukaSaringan}
					aria-controls={idSaringan}
					onclick={() => (bukaSaringan = !bukaSaringan)}
				>
					<Ikon nama="tampilan" /> Saringan{jumlahSaringan ? ` (${jumlahSaringan})` : ''}
				</button>
			{/if}
			{#if disaring}
				<button
					type="button"
					class="polos"
					onclick={() => {
						saringan = awal();
						keAwal();
					}}>Atur ulang</button
				>
			{/if}
			<div class="kanan"><MenuEkspor {lembar} mati={!cocok.length} /></div>
		</div>

		{#if bisaDisaring && bukaSaringan}
			<div class="saringan tak-cetak" id={idSaringan}>
				{#each kolom.filter((k) => k.saring === 'pilihan') as k (k.judul)}
					<label>
						<span>{k.judul}</span>
						<select
							aria-label="Saring {k.judul}"
							value={saringan.pilihan[k.judul] ?? ''}
							onchange={(e) => {
								saringan.pilihan[k.judul] = e.currentTarget.value;
								keAwal();
							}}
						>
							<option value="">Semua</option>
							{#each pilihan(data, k) as nilai (nilai)}<option value={nilai}>{nilai}</option>{/each}
						</select>
					</label>
				{/each}
				{#if adaTanggal}
					<label>
						<span>Dari tanggal</span>
						<input type="date" bind:value={saringan.dari} oninput={keAwal} />
					</label>
					<label>
						<span>Sampai tanggal</span>
						<input type="date" bind:value={saringan.sampai} oninput={keAwal} />
					</label>
				{/if}
			</div>
		{/if}

		{#if !cocok.length}
			<p role="status" class="tanpa">Tidak ada baris yang cocok dengan saringan.</p>
		{:else}
			<!-- Bisa difokus supaya tabel lebar dapat digeser dengan papan ketik. -->
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<div class="geser" role="region" aria-label={judul} tabindex="0">
				<table aria-label={judul} aria-busy={memuat}>
					<thead>
						<tr>
							{#each kolom as k (k.judul)}
								<th scope="col" class:angka={k.angka}>{k.judul}</th>
							{/each}
							{#if aksi}<th scope="col">Tindakan</th>{/if}
						</tr>
					</thead>
					<tbody>
						{#each tampil.baris as baris, n (kunci(baris, n))}
							<tr>
								{#each kolom as k (k.judul)}
									<td class:angka={k.angka}>
										{#if k.tautan}
											<a href={ke(k.tautan(baris))}>{k.isi(baris)}</a>
										{:else if k.klik?.(baris)}
											<button type="button" class="nama" onclick={k.klik(baris)}>
												{k.isi(baris)}
											</button>
										{:else if k.nada}
											<span class="lencana {k.nada(baris)}">{k.isi(baris)}</span>
										{:else if k.butir && k.butir(baris).length}
											<ul class="butir">
												{#each k.butir(baris) as b (b)}<li>{b}</li>{/each}
											</ul>
										{:else if k.tampil}
											<span title={k.isi(baris)}>{k.tampil(baris)}</span>
										{:else}
											{k.isi(baris)}
										{/if}
									</td>
								{/each}
								{#if aksi}<td><div class="aksi">{@render aksi(baris)}</div></td>{/if}
							</tr>
						{/each}
					</tbody>
				</table>
			</div>

			<div class="kaki">
				<Paginasi
					{judul}
					halaman={tampil.halaman}
					jumlahHalaman={tampil.jumlahHalaman}
					total={cocok.length}
					{ukuran}
					pilihanUkuran={[...new Set([ukuranAwal, 10, 20, 50, 100])].sort((a, b) => a - b)}
					onhalaman={(h) => (halaman = h)}
					onukuran={(u) => {
						dipilihUkuran = u;
						keAwal();
					}}
				/>
			</div>
		{/if}
	</div>
{/if}

<style>
	.panel {
		background: var(--permukaan);
		border: 1px solid var(--garis);
		border-radius: var(--radius-kartu);
		box-shadow: var(--bayang);
	}

	/* Di dalam kartu, tabel menyatu dengan kartunya. */
	:global(.kartu) .panel {
		border: 0;
		border-radius: 0;
		box-shadow: none;
	}

	:global(.kartu) :is(.alat, .kaki) {
		padding-inline: 0;
	}

	.alat {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
		padding: 0.75rem;
	}

	.cari {
		flex: 1 1 12rem;
		min-width: 0;
		max-width: 22rem;
	}

	.polos {
		color: var(--utama);
		background: transparent;
		border-color: transparent;
	}

	.kanan {
		margin-left: auto;
	}

	.saringan {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(11rem, 100%), 1fr));
		gap: 0.75rem;
		padding: 0.75rem;
		background: var(--permukaan-redup);
		border-top: 1px solid var(--garis);
	}

	.saringan label {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		min-width: 0;
		font-size: 0.75rem;
		color: var(--teks-redup);
	}

	.saringan :is(input, select) {
		width: 100%;
		font-size: 0.875rem;
	}

	.tanpa {
		margin: 0;
		padding: 2rem 1rem;
		text-align: center;
		color: var(--teks-redup);
		border-top: 1px solid var(--garis);
	}

	.geser {
		overflow-x: auto;
		border-top: 1px solid var(--garis);
	}

	th {
		white-space: nowrap;
	}

	th,
	td {
		vertical-align: middle;
	}

	.nama {
		justify-content: flex-start;
		min-width: 9rem;
		min-height: 2.25rem;
		padding: 0;
		text-align: left;
		color: var(--utama);
		text-decoration: underline;
		background: transparent;
		border-color: transparent;
	}

	.angka {
		text-align: right;
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
	}

	.butir {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem;
		max-width: 34rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.butir li {
		padding: 0.0625rem 0.4375rem;
		font-size: 0.75rem;
		background: var(--permukaan-redup);
		border: 1px solid var(--garis);
		border-radius: 0.375rem;
	}

	.aksi {
		display: flex;
		gap: 0.5rem;
	}

	.aksi :global(button) {
		min-height: 2.25rem;
		white-space: nowrap;
	}

	.kaki {
		padding: 0 0.75rem 0.75rem;
	}

	@media (max-width: 40rem) {
		.cari {
			flex-basis: 100%;
			max-width: none;
		}
	}
</style>
