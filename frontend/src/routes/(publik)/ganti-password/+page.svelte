<script lang="ts">
	import { identitas } from '#lib/identitas.svelte.ts';
	import { jalurAplikasi, ke } from '#lib/alamat.ts';
	import { onMount, untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { ambil, api, GalatApi } from '#lib/api/client.ts';
	import { keluar, sesi, siapkanCsrf } from '#lib/auth.svelte.ts';
	import { Formulir } from '#lib/formulir.svelte.ts';
	import Isian from '#lib/komponen/Isian.svelte';
	import { cekPassword, cekWajib, tujuanAman } from '#lib/validasi.ts';

	const formulir = new Formulir();
	let passwordLama = $state('');
	let passwordBaru = $state('');
	let diperiksa = $state(false);
	let galatLain = $state('');

	onMount(async () => {
		try {
			await sesi.muat();
			diperiksa = true;
		} catch (galat) {
			if (!(galat instanceof GalatApi)) throw galat;
			galatLain = `${galat.message}. Muat ulang halaman.`;
		}
	});

	$effect(() => {
		if (!diperiksa || sesi.saya) return;
		untrack(() => {
			const lanjut = encodeURIComponent(jalurAplikasi(page.url.pathname) + page.url.search);
			goto(ke(`/masuk?lanjut=${lanjut}`), { replace: true });
		});
	});

	async function ganti() {
		await siapkanCsrf();
		await ambil(api.POST('/api/auth/ganti-password', { body: { passwordLama, passwordBaru } }));
		await sesi.muat();
		await goto(ke(tujuanAman(page.url.searchParams.get('lanjut'))), { replace: true });
	}

	async function keluarAkun() {
		galatLain = '';
		try {
			await keluar();
		} catch (galat) {
			if (!(galat instanceof GalatApi)) throw galat;
			galatLain = galat.message;
		}
	}
</script>

<svelte:head><title>Ganti password - {identitas.nama}</title></svelte:head>

<h1>Ganti password</h1>

<p role="alert">{galatLain || formulir.pesan}</p>

{#if sesi.saya}
	{#if sesi.saya.wajibGantiPassword}
		<p>Password awal harus diganti sebelum memakai aplikasi.</p>
	{/if}
	<form
		novalidate
		onsubmit={(event) =>
			formulir.kirim(
				event,
				{ passwordLama: cekWajib(passwordLama), passwordBaru: cekPassword(passwordBaru) },
				ganti
			)}
	>
		<Isian
			label="Password lama"
			name="passwordLama"
			type="password"
			autocomplete="current-password"
			bind:value={passwordLama}
			galat={formulir.errors.passwordLama}
		/>
		<Isian
			label="Password baru"
			name="passwordBaru"
			type="password"
			autocomplete="new-password"
			petunjuk="Paling sedikit 12 karakter"
			bind:value={passwordBaru}
			galat={formulir.errors.passwordBaru}
		/>
		<button type="submit" disabled={formulir.mengirim}>Simpan password</button>
	</form>

	{#if sesi.saya.wajibGantiPassword}
		<p><button type="button" class="sekunder" onclick={keluarAkun}>Keluar</button></p>
	{:else}
		<p><a href={ke('/')}>Kembali ke beranda</a></p>
	{/if}
{/if}
