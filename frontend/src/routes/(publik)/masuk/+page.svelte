<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { ambil, api, GalatApi } from '#lib/api/client.ts';
	import { sesi, siapkanCsrf } from '#lib/auth.svelte.ts';
	import { Formulir } from '#lib/formulir.svelte.ts';
	import Isian from '#lib/komponen/Isian.svelte';
	import { cekEmail, cekWajib, tujuanAman } from '#lib/validasi.ts';

	const formulir = new Formulir();
	let email = $state('');
	let password = $state('');

	async function masuk() {
		await siapkanCsrf();
		try {
			sesi.saya = await ambil(api.POST('/api/auth/login', { body: { email, password } }));
		} catch (galat) {
			// Sesi lain di peramban ini masih harus mengganti password.
			if (!(galat instanceof GalatApi && galat.kode === 'WAJIB_GANTI_PASSWORD')) throw galat;
			await goto('/ganti-password');
			return;
		}
		await goto(tujuanAman(page.url.searchParams.get('lanjut')), { replace: true });
	}
</script>

<svelte:head><title>Masuk - SIMDIA</title></svelte:head>

<h1>Masuk</h1>

<form
	novalidate
	onsubmit={(event) =>
		formulir.kirim(event, { email: cekEmail(email), password: cekWajib(password) }, masuk)}
>
	<p role="alert">{formulir.pesan}</p>
	<Isian
		label="Email"
		name="email"
		type="email"
		autocomplete="username"
		bind:value={email}
		galat={formulir.errors.email}
	/>
	<Isian
		label="Password"
		name="password"
		type="password"
		autocomplete="current-password"
		bind:value={password}
		galat={formulir.errors.password}
	/>
	<button type="submit" disabled={formulir.mengirim}>Masuk</button>
</form>

<p><a href="/lupa-password">Lupa password</a></p>
<p>Belum punya akun? <a href="/daftar">Daftar</a></p>
