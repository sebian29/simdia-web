<script lang="ts">
	import type { Snippet } from 'svelte';
	import Ikon from './Ikon.svelte';
	import type { FullAutoFill, HTMLInputAttributes } from 'svelte/elements';

	type Props = {
		label: string;
		name: string;
		value: string;
		galat?: string;
		petunjuk?: string;
		type?: 'text' | 'email' | 'password' | 'date';
		opsional?: boolean;
		autocomplete?: FullAutoFill;
		/** Batas akhir untuk `type="date"`. */
		max?: string;
		inputmode?: HTMLInputAttributes['inputmode'];
		/** Berisi `<option>`; bila ada, isian menjadi pilihan. */
		children?: Snippet;
	};

	let {
		label,
		name,
		value = $bindable(),
		galat,
		petunjuk,
		type = 'text',
		opsional = false,
		autocomplete,
		max,
		inputmode,
		children
	}: Props = $props();

	const id = $props.id();
	let terlihat = $state(false);
	let keterangan = $derived(
		[petunjuk && `${id}-petunjuk`, galat && `${id}-galat`].filter(Boolean).join(' ') || undefined
	);
</script>

<div class="isian">
	<label for={id}>{label}</label>
	{#if children}
		<select
			{id}
			{name}
			bind:value
			required={!opsional}
			aria-invalid={galat ? 'true' : undefined}
			aria-describedby={keterangan}
		>
			{@render children()}
		</select>
	{:else if type === 'password'}
		<div class="sandi">
			<input
				{id}
				{name}
				type={terlihat ? 'text' : 'password'}
				{value}
				{autocomplete}
				required={!opsional}
				oninput={(event) => (value = event.currentTarget.value)}
				aria-invalid={galat ? 'true' : undefined}
				aria-describedby={keterangan}
			/>
			<button
				type="button"
				class="intip"
				aria-label="Tampilkan sandi"
				aria-pressed={terlihat}
				onclick={() => (terlihat = !terlihat)}
			>
				<Ikon nama={terlihat ? 'mataTutup' : 'mata'} />
			</button>
		</div>
	{:else}
		<input
			{id}
			{name}
			{type}
			{value}
			{autocomplete}
			{max}
			{inputmode}
			required={!opsional}
			oninput={(event) => (value = event.currentTarget.value)}
			aria-invalid={galat ? 'true' : undefined}
			aria-describedby={keterangan}
		/>
	{/if}
	{#if petunjuk}<p id="{id}-petunjuk" class="petunjuk">{petunjuk}</p>{/if}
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

	input,
	select {
		width: 100%;
		min-height: 2.75rem;
		padding: 0.5rem 0.75rem;
		font: inherit;
		color: inherit;
		background: var(--permukaan);
		border: 1px solid var(--teks-redup);
		border-radius: var(--radius);
	}

	.sandi {
		position: relative;
	}

	.sandi input {
		padding-right: 3rem;
	}

	/* Menang atas gaya tombol kirim di halaman masuk. */
	.sandi button.intip.intip {
		position: absolute;
		top: 0;
		right: 0;
		width: 2.75rem;
		height: 100%;
		min-height: 0;
		padding: 0;
		color: var(--teks-redup);
		background: transparent;
		border: 0;
	}

	[aria-invalid='true'] {
		border: 2px solid var(--bahaya);
	}

	p {
		margin: 0.25rem 0 0;
		font-size: 0.875rem;
	}

	.petunjuk {
		color: var(--teks-redup);
	}

	.galat {
		color: var(--bahaya);
	}
</style>
