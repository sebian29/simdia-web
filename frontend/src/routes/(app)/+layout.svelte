<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { menuUntuk } from '#lib/menu.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	// Sementara: belum ada login. Task 3 menggantinya dengan hak dari sesi pengguna.
	const HAK_SEMENTARA = [
		'transaksi:baca',
		'opname:baca',
		'laporan:baca',
		'barang:baca',
		'kodefikasi:baca',
		'unit:baca',
		'pengguna:baca',
		'peran:kelola',
		'audit:baca',
		'periode:kelola'
	];
	const menu = menuUntuk(HAK_SEMENTARA);

	let terbuka = $state(false);
	let tombol: HTMLButtonElement;

	afterNavigate(() => {
		terbuka = false;
	});

	function tutupDenganEscape(event: KeyboardEvent) {
		if (event.key !== 'Escape' || !terbuka) return;
		terbuka = false;
		tombol.focus();
	}

	function sedangDibuka(href: string) {
		return page.url.pathname === href || page.url.pathname.startsWith(`${href}/`);
	}
</script>

<svelte:window onkeydown={tutupDenganEscape} />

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
	</nav>

	<main id="isi" tabindex="-1">
		{@render children()}
	</main>
</div>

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

	button {
		display: none;
		min-height: 2.75rem;
		padding: 0 1rem;
		font: inherit;
		color: inherit;
		background: #ffffff;
		border: 1px solid #595959;
		border-radius: 4px;
		cursor: pointer;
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

		button {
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
