<script lang="ts">
	import { jalurAplikasi, ke } from '#lib/alamat.ts';
	import { identitas } from '#lib/identitas.svelte.ts';
	import LogoSitus from '#lib/komponen/LogoSitus.svelte';
	import { onMount, untrack } from 'svelte';
	import { afterNavigate, goto } from '$app/navigation';
	import { page } from '$app/state';
	import { GalatApi } from '#lib/api/client.ts';
	import { keluar, sesi } from '#lib/auth.svelte.ts';
	import Avatar from '#lib/komponen/Avatar.svelte';
	import CariMenu from '#lib/komponen/CariMenu.svelte';
	import Ikon from '#lib/komponen/Ikon.svelte';
	import TombolTema from '#lib/komponen/TombolTema.svelte';
	import MenuPengguna from '#lib/komponen/MenuPengguna.svelte';
	import PenandaProses from '#lib/komponen/PenandaProses.svelte';
	import { pekerjaan } from '#lib/pekerjaan.svelte.ts';
	import { tema } from '#lib/tema.svelte.ts';
	import { hakHalaman, menuUntuk } from '#lib/menu.ts';
	import { judulPeran } from '#lib/peran.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	// Isi aplikasi baru dirender setelah sesi diketahui dan boleh dipakai.
	let boleh = $derived(sesi.saya !== null && !sesi.saya.wajibGantiPassword);
	let menu = $derived(menuUntuk(sesi.saya?.hak ?? []));
	let grup = $derived(
		[...new Set(menu.map((m) => m.grup))].map((nama) => ({
			nama,
			butir: menu.filter((m) => m.grup === nama)
		}))
	);
	let peran = $derived(sesi.saya?.peran[0]);
	// Halaman transaksi sudah punya tombol catatnya sendiri.
	let jalur = $derived(jalurAplikasi(page.url.pathname));
	let tawarkanCatat = $derived(
		sesi.punya('transaksi:buat') && !jalur.startsWith('/transaksi')
	);
	let hakWajib = $derived(hakHalaman(jalur));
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

	$effect(() => {
		const preferensi = sesi.saya?.preferensi;
		if (preferensi) untrack(() => tema.pakai(preferensi));
	});

	// Proses yang masih berjalan sejak sebelum halaman ini dibuka ikut dipantau.
	$effect(() => {
		if (boleh && sesi.punya('barang:baca')) untrack(() => void pekerjaan.muat());
	});

	// Juga berjalan bila sesi habis di tengah pemakaian.
	$effect(() => {
		if (!diperiksa || boleh) return;
		const halaman = sesi.saya ? '/ganti-password' : '/masuk';
		untrack(() => {
			const lanjut = encodeURIComponent(jalurAplikasi(page.url.pathname) + page.url.search);
			goto(ke(`${halaman}?lanjut=${lanjut}`), { replace: true });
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

	let ciut = $state(false);
	onMount(() => {
		ciut = localStorage.getItem('simdia-sisi') === 'ciut';
	});

	function ubahLebar() {
		ciut = !ciut;
		localStorage.setItem('simdia-sisi', ciut ? 'ciut' : 'lebar');
	}

	afterNavigate(() => {
		terbuka = false;
	});

	function tutupDenganEscape(event: KeyboardEvent) {
		if (event.key !== 'Escape' || !terbuka) return;
		terbuka = false;
		tombol?.focus();
	}

	function sedangDibuka(href: string) {
		return jalur === href || jalur.startsWith(`${href}/`);
	}
</script>

<svelte:window onkeydown={tutupDenganEscape} />

{#if boleh}
	<a class="lewati" href="#isi">Lewati ke isi</a>

	<div class="kerangka" class:ciut>
		<header>
			<button
				bind:this={tombol}
				type="button"
				class="tombol-menu"
				aria-expanded={terbuka}
				aria-controls="navigasi"
				onclick={() => (terbuka = !terbuka)}
			>
				<Ikon nama="menu" /> Menu
			</button>
			<button
				type="button"
				class="tombol-ciut"
				aria-label={ciut ? 'Lebarkan menu samping' : 'Ciutkan menu samping'}
				aria-pressed={ciut}
				onclick={ubahLebar}
			>
				<Ikon nama="ciut" />
			</button>
			<CariMenu {menu} />
			<div class="aksi">
				{#if tawarkanCatat}
					<a class="tombol utama" href={ke('/transaksi/baru')}><Ikon nama="tambah" /> <span>Dokumen baru</span></a>
				{/if}
				<PenandaProses />
				<TombolTema />
				<MenuPengguna onkeluar={keluarAkun} />
			</div>
		</header>

		<nav id="navigasi" aria-label="Menu utama" class:terbuka>
			<div class="merek">
				<LogoSitus />
				<span class="teks"><strong>{identitas.nama}</strong><small>Persediaan Barang</small></span>
			</div>
			<div class="daftar">
				<ul>
					<li>
						<a href={ke('/')} title="Beranda" aria-current={jalur === '/' ? 'page' : undefined}>
							<Ikon nama="beranda" /> <span class="teks">Beranda</span>
						</a>
					</li>
				</ul>
				{#each grup as g (g.nama)}
					<p class="judul-grup">{g.nama}</p>
					<ul>
						{#each g.butir as item (item.href)}
							<li>
								<a
									href={ke(item.href)}
									title={item.label}
									aria-current={sedangDibuka(item.href) ? 'page' : undefined}
								>
									<Ikon nama={item.ikon} />
									<span class="teks">{item.label}</span>
								</a>
							</li>
						{/each}
					</ul>
				{/each}
			</div>
			{#if sesi.saya}
				<div class="pemilik" title="{sesi.saya.nama}, {peran?.unitNama ?? ''}">
					<Avatar nama={sesi.saya.nama} foto={sesi.saya.foto} />
					<span class="teks">
						<strong>{sesi.saya.nama}</strong>
						{#if peran}
							<span>{peran.unitNama}</span>
							<small>{judulPeran(peran.kode)}</small>
						{/if}
					</span>
				</div>
			{/if}
		</nav>

		<main id="isi" tabindex="-1">
			{#if galat}<p role="alert">{galat}</p>{/if}
			{#if hakWajib && !sesi.punya(hakWajib)}
				<h1>Akses ditolak</h1>
				<p role="alert">Anda tidak berhak membuka halaman ini.</p>
				<p><a class="tombol" href={ke('/')}>Kembali ke Beranda</a></p>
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
		z-index: 3;
		padding: 0.5rem 1rem;
		background: var(--permukaan);
		border: 1px solid var(--garis-kuat);
		border-radius: var(--radius);
	}

	.lewati:focus {
		top: 0.5rem;
	}

	.kerangka {
		display: grid;
		grid-template-columns: 16.25rem minmax(0, 1fr);
		grid-template-rows: auto 1fr;
		grid-template-areas:
			'menu kepala'
			'menu isi';
		min-height: 100vh;
	}

	header {
		grid-area: kepala;
		position: sticky;
		top: 0;
		z-index: 2;
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-height: 4rem;
		padding: 0.5rem 1.5rem;
		background: color-mix(in srgb, var(--latar) 85%, transparent);
		backdrop-filter: blur(8px);
		border-bottom: 1px solid var(--garis);
	}

	.tombol-menu {
		display: none;
	}

	.tombol-ciut {
		min-width: 2.5rem;
		padding: 0;
		background: transparent;
		border-color: transparent;
	}

	.ciut .tombol-ciut :global(svg) {
		transform: rotate(180deg);
	}

	.aksi {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		margin-left: auto;
	}

	nav {
		grid-area: menu;
		position: sticky;
		top: 0;
		z-index: 2;
		display: flex;
		flex-direction: column;
		align-self: start;
		height: 100vh;
		color: var(--sisi-teks);
		background: var(--sisi);
		border-right: 1px solid var(--sisi-garis);
	}

	.merek {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-height: 4rem;
		padding: 0.5rem 1rem;
		color: #ffffff;
		line-height: 1.3;
		border-bottom: 1px solid var(--sisi-garis);
	}

	.merek small {
		display: block;
		color: var(--sisi-redup);
	}

	.daftar {
		flex: 1;
		padding: 0.75rem;
		overflow-y: auto;
	}

	.judul-grup {
		margin: 1.25rem 0 0.375rem;
		padding: 0 0.75rem;
		font-size: 0.6875rem;
		font-weight: 600;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--sisi-redup);
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	ul a {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-height: 2.5rem;
		margin-bottom: 2px;
		padding: 0 0.75rem;
		color: var(--sisi-teks);
		text-decoration: none;
		border-radius: var(--radius);
	}

	ul a:hover {
		color: #ffffff;
		background: var(--sisi-aktif);
	}

	ul a[aria-current='page'] {
		font-weight: 600;
		color: var(--sisi-utama);
		background: var(--sisi-aktif);
	}

	.pemilik {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding: 0.875rem 1rem;
		line-height: 1.35;
		border-top: 1px solid var(--sisi-garis);
	}

	.pemilik .teks {
		display: flex;
		flex-direction: column;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.pemilik strong {
		font-size: 0.8125rem;
		color: #ffffff;
	}

	.pemilik .teks > span {
		font-size: 0.75rem;
	}

	.pemilik small {
		color: var(--sisi-redup);
	}

	nav :focus-visible {
		outline-color: var(--sisi-utama);
	}

	main {
		grid-area: isi;
		width: 100%;
		max-width: 90rem;
		margin: 0 auto;
		padding: 1.5rem;
	}

	.tunggu {
		margin: 0 auto;
	}

	@media (min-width: 56.01rem) {
		.kerangka.ciut {
			grid-template-columns: 4.5rem minmax(0, 1fr);
		}

		.ciut .teks,
		.ciut .judul-grup {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}

		.ciut ul + .judul-grup + ul {
			margin-top: 0.75rem;
		}

		.ciut ul a,
		.ciut .merek,
		.ciut .pemilik {
			justify-content: center;
			padding-inline: 0;
		}
	}

	@media (max-width: 56rem) {
		.kerangka {
			grid-template-columns: minmax(0, 1fr);
			grid-template-rows: auto auto 1fr;
			grid-template-areas:
				'kepala'
				'menu'
				'isi';
		}

		header {
			position: static;
			flex-wrap: wrap;
			padding: 0.5rem 1rem;
		}

		.tombol-menu {
			display: inline-flex;
		}

		.tombol-ciut {
			display: none;
		}

		.aksi a span {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}

		nav {
			position: static;
			display: none;
			height: auto;
		}

		nav.terbuka {
			display: flex;
		}

		main {
			padding: 1rem;
		}
	}
</style>
