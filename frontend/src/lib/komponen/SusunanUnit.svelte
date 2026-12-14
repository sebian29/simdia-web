<!-- Susunan berjenjang: Urusan > Bidang > Satuan kerja (OPD) > Sub satuan kerja. -->
<script lang="ts">
	import { SvelteSet } from 'svelte/reactivity';
	import type { components } from '#lib/api/schema.d.ts';

	type Unit = components['schemas']['Unit'];
	type Urusan = components['schemas']['Urusan'];
	type Props = { daftar: Unit[]; urusan: Urusan[]; onpilih: (id: string) => void };

	let { daftar, urusan, onpilih }: Props = $props();

	let cari = $state('');
	const dibuka = new SvelteSet<string>();

	const urut = (a: Unit, b: Unit) =>
		a.kodeLokasi.localeCompare(b.kodeLokasi, 'id', { numeric: true });

	let puncak = $derived(daftar.find((u) => u.parentId === null));
	let anak = $derived.by(() => {
		const peta = new Map<string, Unit[]>();
		for (const u of [...daftar].sort(urut)) {
			if (u.parentId) peta.set(u.parentId, [...(peta.get(u.parentId) ?? []), u]);
		}
		return peta;
	});
	// Satuan kerja: anak unit puncak, atau unit teratas bila cakupan akun tidak sampai ke puncak.
	let opd = $derived.by(() => {
		const ada = new Set(daftar.map((u) => u.id));
		return daftar
			.filter((u) => u !== puncak && (u.parentId === puncak?.id || !ada.has(u.parentId ?? '')))
			.sort(urut);
	});

	let kata = $derived(cari.trim().toLowerCase());
	/** Unit yang cocok beserta semua leluhurnya; null bila tidak sedang mencari. */
	let cocok = $derived.by(() => {
		if (!kata) return null;
		const induk = new Map(daftar.map((u) => [u.id, u.parentId]));
		const hasil = new Set<string>();
		for (const u of daftar) {
			if (!`${u.kodeLokasi} ${u.nama}`.toLowerCase().includes(kata)) continue;
			for (let id: string | null | undefined = u.id; id; id = induk.get(id)) hasil.add(id);
		}
		return hasil;
	});
	const terlihat = (u: Unit) => !cocok || cocok.has(u.id);

	let pohon = $derived.by(() => {
		const tampil = opd.filter(terlihat);
		const dikenal = new Set(urusan.flatMap((u) => u.bidang.map((b) => b.kode)));
		const susunan = urusan.map((u) => ({
			...u,
			bidang: u.bidang
				.map((b) => ({ ...b, opd: tampil.filter((o) => o.bidangKode === b.kode) }))
				.filter((b) => b.opd.length)
		}));
		const lain = tampil.filter((o) => !o.bidangKode || !dikenal.has(o.bidangKode));
		if (lain.length) {
			susunan.push({
				kode: '-',
				nama: 'Tanpa bidang urusan',
				bidang: [{ kode: '-', nama: 'Belum ditentukan', opd: lain }]
			});
		}
		return susunan.filter((u) => u.bidang.length);
	});

	const jumlah = (u: (typeof pohon)[number]) => u.bidang.reduce((n, b) => n + b.opd.length, 0);
</script>

{#snippet unit(u: Unit)}
	{@const turunan = (anak.get(u.id) ?? []).filter(terlihat)}
	{@const buka = cocok !== null || dibuka.has(u.id)}
	<li>
		<div class="baris">
			{#if turunan.length}
				<button
					type="button"
					class="buka"
					aria-expanded={buka}
					aria-label="Sub satuan kerja {u.nama}"
					onclick={() => (dibuka.has(u.id) ? dibuka.delete(u.id) : dibuka.add(u.id))}
				>
					<span class="panah" aria-hidden="true"></span>
				</button>
			{:else}
				<span class="buka"></span>
			{/if}
			<button type="button" class="nama" aria-label={u.nama} onclick={() => onpilih(u.id)}>
				<small>{u.kodeLokasi}</small>
				<span>{u.nama}</span>
			</button>
			{#if !u.aktif}<span class="lencana netral">Nonaktif</span>{/if}
			{#if turunan.length}<small class="hitung">{turunan.length} sub</small>{/if}
		</div>
		{#if buka && turunan.length}
			<ul>
				{#each turunan as s (s.id)}
					{@render unit(s)}
				{/each}
			</ul>
		{/if}
	</li>
{/snippet}

<div class="susunan">
	<div class="alat">
		<input
			type="search"
			aria-label="Cari satuan kerja"
			placeholder="Cari kode atau nama"
			bind:value={cari}
		/>
		{#if puncak && terlihat(puncak)}
			<button type="button" onclick={() => onpilih(puncak!.id)}>{puncak.nama}</button>
		{/if}
	</div>

	{#each pohon as u (u.kode)}
		<details class="urusan" open>
			<summary>
				<span>{u.kode === '-' ? u.nama : `${u.kode}. ${u.nama}`}</span>
				<small>{jumlah(u)} satuan kerja</small>
			</summary>
			{#each u.bidang as b (b.kode)}
				<details class="bidang" open>
					<summary>
						<span>{b.kode === '-' ? b.nama : `${b.kode} ${b.nama}`}</span>
						<small>{b.opd.length}</small>
					</summary>
					<ul>
						{#each b.opd as o (o.id)}
							{@render unit(o)}
						{/each}
					</ul>
				</details>
			{/each}
		</details>
	{:else}
		<p>{kata ? 'Tidak ada satuan kerja yang cocok.' : 'Belum ada satuan kerja.'}</p>
	{/each}
</div>

<style>
	.susunan {
		padding: 1rem;
		background: var(--permukaan);
		border: 1px solid var(--garis);
		border-radius: var(--radius-kartu);
	}

	.alat {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin-bottom: 0.75rem;
	}

	.alat input {
		flex: 0 1 20rem;
		min-height: 2.75rem;
	}

	summary {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		min-height: 44px;
		cursor: pointer;
		border-bottom: 1px solid var(--garis);
	}

	summary::before {
		flex: none;
		content: '';
		border-top: 0.3125rem solid transparent;
		border-bottom: 0.3125rem solid transparent;
		border-left: 0.4375rem solid currentcolor;
	}

	[open] > summary::before {
		rotate: 90deg;
	}

	summary span {
		flex: 1;
	}

	.urusan > summary {
		font-weight: 700;
	}

	.bidang {
		margin-left: 1rem;
	}

	.bidang > summary {
		font-weight: 600;
	}

	small {
		color: var(--teks-redup);
		font-variant-numeric: tabular-nums;
	}

	ul {
		margin: 0;
		padding: 0 0 0 1rem;
		list-style: none;
	}

	ul ul {
		padding-left: 2rem;
	}

	.baris {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	.buka {
		display: grid;
		flex: none;
		place-items: center;
		width: 2.75rem;
		min-height: 2.75rem;
		padding: 0;
		background: transparent;
		border: 0;
	}

	.panah {
		border-top: 0.3125rem solid transparent;
		border-bottom: 0.3125rem solid transparent;
		border-left: 0.4375rem solid var(--teks-redup);
	}

	[aria-expanded='true'] .panah {
		rotate: 90deg;
	}

	.nama {
		display: flex;
		flex: 1;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 0.75rem;
		min-height: 2.75rem;
		justify-content: flex-start;
		min-width: 0;
		text-align: left;
		background: transparent;
		border: 0;
	}

	.nama:hover {
		background: var(--utama-latar);
	}

	.nama small {
		min-width: 6.5rem;
	}

	.hitung {
		flex: none;
	}

	@media (max-width: 40rem) {
		.susunan {
			padding: 0.5rem;
		}

		.alat input {
			flex-basis: 100%;
		}

		.bidang,
		ul {
			margin-left: 0;
			padding-left: 0;
		}

		ul ul {
			padding-left: 1.5rem;
		}

		.nama small {
			min-width: 100%;
		}
	}
</style>
