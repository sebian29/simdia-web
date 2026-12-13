<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { afterNavigate, goto } from '$app/navigation';
	import { page } from '$app/state';
	import { GalatApi } from '#lib/api/client.ts';
	import { keluar, sesi } from '#lib/auth.svelte.ts';
	import { hakHalaman, menuUntuk } from '#lib/menu.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	// Isi aplikasi baru dirender setelah sesi diketahui dan boleh dipakai.
	let boleh = $derived(sesi.saya !== null && !sesi.saya.wajibGantiPassword);
	let menu = $derived(menuUntuk(sesi.saya?.hak ?? []));
	let hakWajib = $derived(hakHalaman(page.url.pathname));
	let diperiksa = $state(false);
	let galat = $state('');

	async function periksaSesi() {
		galat = '';
		try {
			if (!sesi.saya) await sesi.muat();
			diperiksa = true;
		} catch (sebab) {
			if (!(sebab instanceof GalatApi)) throw sebab;
			galat = sebab.message;
		}
	}

	onMount(periksaSesi);

	// Juga berjalan bila sesi habis di tengah pemakaian.
	$effect(() => {
		if (!diperiksa || boleh) return;
		const halaman = sesi.saya ? '/ganti-password' : '/masuk';
		untrack(() => {
			const lanjut = encodeURIComponent(page.url.pathname + page.url.search);
			goto(`${halaman}?lanjut=${lanjut}`, { replace: true });
		});
	});

	async function keluarAkun() {
		galat = '';
		try {
			await keluar();
		} catch (sebab) {
			if (!(sebab instanceof GalatApi)) throw sebab;
			galat = sebab.message;
		}
	}

	let terbuka = $state(false);
	let tombol = $state<HTMLButtonElement>();

	afterNavigate(() => {
		terbuka = false;
	});

	function tutupDenganEscape(event: KeyboardEvent) {
		if (event.key !== 'Escape' || !terbuka) return;
		terbuka = false;
		tombol?.focus();
	}

	function sedangDibuka(href: string) {
		return page.url.pathname === href || page.url.pathname.startsWith(`${href}/`);
	}
</script>

<svelte:window onkeydown={tutupDenganEscape} />

{#if boleh}
	<a class="lewati" href="#isi">Lewati ke isi</a>

	<div class="kerangka">
		<header>
			<a class="nama" href="/">SIMDIA</a>
			<button
				bind:this={tombol}
				type="button"
				aria-expanded={terbuka}
				aria-controls="navigasi"
				onclick={() => (terbuka = !terbuka)}
			>
				Menu
			</button>
		</header>

		<nav id="navigasi" aria-label="Menu utama" class:terbuka>
			<ul>
				{#each menu as item (item.href)}
					<li>
						<a href={item.href} aria-current={sedangDibuka(item.href) ? 'page' : undefined}>
							{item.label}
						</a>
					</li>
				{/each}
			</ul>
			<div class="akun">
				<p>{sesi.saya?.nama}</p>
				<a href="/ganti-password">Ganti password</a>
				<button type="button" onclick={keluarAkun}>Keluar</button>
			</div>
		</nav>

		<main id="isi" tabindex="-1">
			{#if galat}<p role="alert">{galat}</p>{/if}
			{#if hakWajib && !sesi.punya(hakWajib)}
				<h1>Akses ditolak</h1>
				<p role="alert">Anda tidak berhak membuka halaman ini.</p>
			{:else}
				{@render children()}
			{/if}
		</main>
	</div>
{:else if galat}
	<main class="tunggu">
		<p role="alert">{galat}</p>
		<button type="button" onclick={periksaSesi}>Coba lagi</button>
	</main>
{:else}
	<main class="tunggu">
		<p role="status">Memeriksa sesi...</p>
	</main>
{/if}

<style>
	.lewati {
		position: absolute;
		left: 0.5rem;
		top: -10rem;
		z-index: 1;
		padding: 0.5rem 1rem;
		background: #ffffff;
		border: 1px solid #595959;
	}

	.lewati:focus {
		top: 0.5rem;
	}

	.kerangka {
		display: grid;
		grid-template-columns: 14rem minmax(0, 1fr);
		grid-template-rows: auto 1fr;
		grid-template-areas:
			'kepala isi'
			'menu isi';
		min-height: 100vh;
	}

	header {
		grid-area: kepala;
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 0.75rem 1rem;
		background: #f2f2f2;
		border-right: 1px solid #c4c4c4;
	}

	.nama {
		font-weight: 700;
		color: inherit;
		text-decoration: none;
	}

	header button {
		display: none;
	}

	.akun {
		margin-top: 1rem;
		border-top: 1px solid #c4c4c4;
		padding-bottom: 1rem;
	}

	.akun p {
		margin: 0.75rem 1rem 0;
		overflow-wrap: anywhere;
		font-size: 0.875rem;
	}

	.akun button {
		margin: 0.5rem 1rem 0;
	}

	.tunggu {
		padding: 1.5rem;
	}

	nav {
		grid-area: menu;
		background: #f2f2f2;
		border-right: 1px solid #c4c4c4;
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	nav a {
		display: block;
		padding: 0.625rem 1rem;
		border-left: 4px solid transparent;
		text-decoration: none;
	}

	nav a:hover {
		text-decoration: underline;
	}

	nav a[aria-current='page'] {
		font-weight: 700;
		background: #ffffff;
		border-left-color: #0b3d91;
	}

	main {
		grid-area: isi;
		padding: 1.5rem;
	}

	@media (max-width: 48rem) {
		.kerangka {
			grid-template-columns: minmax(0, 1fr);
			grid-template-rows: auto auto 1fr;
			grid-template-areas:
				'kepala'
				'menu'
				'isi';
		}

		header,
		nav {
			border-right: 0;
			border-bottom: 1px solid #c4c4c4;
		}

		header button {
			display: block;
		}

		nav {
			display: none;
		}

		nav.terbuka {
			display: block;
		}

		main {
			padding: 1rem;
		}
	}
</style>
