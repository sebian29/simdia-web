<!-- Pencari barang (pola combobox ARIA): ketik nama atau kode, pilih dengan panah dan Enter. -->
<script lang="ts">
	import { tick } from 'svelte';
	import type { components } from '#lib/api/schema.d.ts';

	type Barang = components['schemas']['Barang'];
	type Props = { daftar: Barang[]; value: string; galat?: string };

	let { daftar, value = $bindable(), galat }: Props = $props();

	const BATAS = 50;
	const id = $props.id();
	let terbuka = $state(false);
	let cari = $state('');
	let sorot = $state(0);

	let dipilih = $derived(daftar.find((b) => b.id === value));
	let cocok = $derived.by(() => {
		const kata = cari.trim().toLowerCase().split(/\s+/);
		return daftar.filter((b) => {
			const isi = `${b.nama} ${b.kode}.${b.nusp}`.toLowerCase();
			return kata.every((k) => isi.includes(k));
		});
	});
	let tampil = $derived(cocok.slice(0, BATAS));

	function buka() {
		if (terbuka) return;
		terbuka = true;
		cari = '';
		sorot = 0;
	}

	function pilih(b: Barang) {
		value = b.id;
		terbuka = false;
	}

	async function geser(arah: number) {
		buka();
		sorot = Math.min(Math.max(sorot + arah, 0), tampil.length - 1);
		await tick();
		document.getElementById(`${id}-${sorot}`)?.scrollIntoView({ block: 'nearest' });
	}

	function tombol(e: KeyboardEvent) {
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			e.preventDefault();
			geser(e.key === 'ArrowDown' ? 1 : -1);
		} else if (e.key === 'Enter' && terbuka) {
			// Enter memilih barang, bukan mengirim formulir.
			e.preventDefault();
			if (tampil[sorot]) pilih(tampil[sorot]);
		} else if (e.key === 'Escape' && terbuka) {
			e.preventDefault();
			e.stopPropagation();
			terbuka = false;
		}
	}
</script>

<div class="isian">
	<label for={id}>Barang</label>
	<div class="bingkai">
		<input
			{id}
			role="combobox"
			autocomplete="off"
			aria-autocomplete="list"
			aria-expanded={terbuka}
			aria-controls="{id}-daftar"
			aria-activedescendant={terbuka && tampil.length ? `${id}-${sorot}` : undefined}
			aria-invalid={galat ? 'true' : undefined}
			aria-describedby="{id}-rinci{galat ? ` ${id}-galat` : ''}"
			placeholder="Ketik nama atau kode barang"
			value={terbuka ? cari : (dipilih?.nama ?? '')}
			onfocus={buka}
			onclick={buka}
			onblur={() => (terbuka = false)}
			oninput={(e) => {
				buka();
				cari = e.currentTarget.value;
				sorot = 0;
			}}
			onkeydown={tombol}
		/>
		<!-- Menekan daftar tidak boleh memindahkan fokus dari isian. -->
		<div
			class="daftar"
			id="{id}-daftar"
			role="listbox"
			aria-label="Barang"
			tabindex="-1"
			hidden={!terbuka}
			onmousedown={(e) => e.preventDefault()}
		>
			{#if terbuka}
				{#each tampil as b, i (b.id)}
					<!-- Papan ketik memilih lewat isian di atas. -->
					<!-- svelte-ignore a11y_click_events_have_key_events -->
					<div
						id="{id}-{i}"
						role="option"
						tabindex="-1"
						aria-label={b.nama}
						aria-selected={i === sorot}
						onclick={() => pilih(b)}
					>
						<span>{b.nama}</span>
						<small>{b.kode}.{b.nusp}, per {b.satuanDasar}</small>
					</div>
				{:else}
					<p>Tidak ada barang yang cocok.</p>
				{/each}
				{#if cocok.length > BATAS}
					<p>{BATAS} dari {cocok.length} barang. Ketik untuk mempersempit.</p>
				{/if}
			{/if}
		</div>
	</div>
	<p id="{id}-rinci" class="rinci">
		{dipilih ? `${dipilih.kode}.${dipilih.nusp}` : 'Belum dipilih'}
	</p>
	{#if galat}<p id="{id}-galat" class="galat">{galat}</p>{/if}
</div>

<style>
	.isian {
		margin-bottom: 1rem;
	}

	label {
		display: block;
		margin-bottom: 0.25rem;
		font-weight: 600;
	}

	.bingkai {
		position: relative;
	}

	input {
		width: 100%;
		min-height: 2.75rem;
	}

	input[aria-invalid='true'] {
		border: 2px solid var(--bahaya);
	}

	.daftar {
		position: absolute;
		z-index: 20;
		top: calc(100% + 0.25rem);
		right: 0;
		left: 0;
		max-height: 18rem;
		overflow-y: auto;
		background: var(--permukaan);
		border: 1px solid var(--garis-kuat);
		border-radius: var(--radius);
		box-shadow: 0 8px 24px rgb(0 0 0 / 0.18);
	}

	[role='option'] {
		display: grid;
		align-content: center;
		min-height: 44px;
		padding: 0.25rem 0.75rem;
		cursor: pointer;
	}

	[role='option'] + [role='option'] {
		border-top: 1px solid var(--garis);
	}

	[role='option']:hover,
	[role='option'][aria-selected='true'] {
		background: var(--utama-latar);
	}

	small {
		color: var(--teks-redup);
		font-variant-numeric: tabular-nums;
	}

	.daftar p {
		margin: 0;
		padding: 0.625rem 0.75rem;
		color: var(--teks-redup);
	}

	.rinci,
	.galat {
		margin: 0.25rem 0 0;
		font-size: 0.875rem;
	}

	.rinci {
		color: var(--teks-redup);
	}

	.galat {
		color: var(--bahaya);
	}
</style>
