<script lang="ts">
	import { ke } from '#lib/alamat.ts';
	import { sesi } from '#lib/auth.svelte.ts';
	import { judulPeran } from '#lib/peran.ts';
	import { tema, type Preferensi } from '#lib/tema.svelte.ts';
	import Avatar from './Avatar.svelte';
	import Ikon from './Ikon.svelte';
	import Menu from './Menu.svelte';

	let { onkeluar }: { onkeluar: () => void } = $props();

	const TEMA: [Preferensi['tema'], string][] = [
		['terang', 'Terang'],
		['gelap', 'Gelap'],
		['sistem', 'Sistem']
	];

	let saya = $derived(sesi.saya);
	let peran = $derived(saya?.peran[0]);
</script>

{#if saya}
	<Menu label="Akun {saya.nama}" bundar>
		{#snippet tombol()}
			<Avatar nama={saya.nama} foto={saya.foto} ukuran={34} />
		{/snippet}
		{#snippet children(tutup)}
			<div class="kepala">
				<Avatar nama={saya.nama} foto={saya.foto} ukuran={44} />
				<div>
					<strong>{saya.nama}</strong>
					<small>{saya.email}</small>
					{#if peran}<small>{judulPeran(peran.kode)}, {peran.unitNama}</small>{/if}
				</div>
			</div>
			<a class="butir" href={ke('/profil')} onclick={tutup}><Ikon nama="profil" /> Profil saya</a>
			<a class="butir" href={ke('/profil#tampilan')} onclick={tutup}>
				<Ikon nama="tampilan" /> Pengaturan tampilan
			</a>
			<fieldset>
				<legend>Tema</legend>
				{#each TEMA as [nilai, label] (nilai)}
					<label class:aktif={tema.preferensi.tema === nilai}>
						<input
							type="radio"
							name="tema-cepat"
							value={nilai}
							checked={tema.preferensi.tema === nilai}
							onchange={() => tema.simpan({ tema: nilai })}
						/>
						{label}
					</label>
				{/each}
			</fieldset>
			<a class="butir" href={ke('/ganti-password')} onclick={tutup}
				><Ikon nama="kunci" /> Ganti password</a
			>
			<button type="button" class="butir" onclick={onkeluar}><Ikon nama="keluar" /> Keluar</button>
		{/snippet}
	</Menu>
{/if}

<style>
	small {
		display: block;
		font-weight: 400;
		color: var(--teks-redup);
		overflow-wrap: anywhere;
	}

	.kepala {
		display: flex;
		gap: 0.75rem;
		width: 17rem;
		padding: 0.5rem 0.625rem 0.75rem;
		margin-bottom: 0.25rem;
		border-bottom: 1px solid var(--garis);
	}

	fieldset {
		display: flex;
		gap: 0.25rem;
		margin: 0.25rem 0;
		padding: 0.25rem;
		background: var(--permukaan-redup);
		border: 0;
	}

	legend {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}

	label {
		position: relative;
		display: grid;
		flex: 1;
		place-items: center;
		min-height: 2.25rem;
		border-radius: var(--radius);
		cursor: pointer;
	}

	label.aktif {
		font-weight: 600;
		background: var(--permukaan);
		box-shadow: var(--bayang);
	}

	label:has(:focus-visible) {
		outline: 3px solid var(--utama);
	}

	input {
		position: absolute;
		opacity: 0;
		pointer-events: none;
	}
</style>
