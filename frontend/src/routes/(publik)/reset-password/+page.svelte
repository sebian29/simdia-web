<script lang="ts">
	import { identitas } from '#lib/identitas.svelte.ts';
	import { ke } from '#lib/alamat.ts';
	import { page } from '$app/state';
	import { ambil, api } from '#lib/api/client.ts';
	import { siapkanCsrf } from '#lib/auth.svelte.ts';
	import { Formulir } from '#lib/formulir.svelte.ts';
	import Isian from '#lib/komponen/Isian.svelte';
	import { cekPassword } from '#lib/validasi.ts';

	const formulir = new Formulir();
	let token = $derived(page.url.searchParams.get('token'));
	let password = $state('');
	let selesai = $state(false);

	async function simpan() {
		await siapkanCsrf();
		await ambil(api.POST('/api/auth/reset-password', { body: { token: token!, password } }));
		selesai = true;
	}
</script>

<svelte:head><title>Reset password - {identitas.nama}</title></svelte:head>

<h1>Reset password</h1>

<p role="status">{selesai ? 'Password sudah diganti. Silakan masuk dengan password baru.' : ''}</p>

{#if !token}
	<p role="alert">Tautan reset tidak lengkap. Minta tautan baru.</p>
{:else if !selesai}
	<form
		novalidate
		onsubmit={(event) => formulir.kirim(event, { password: cekPassword(password) }, simpan)}
	>
		<p role="alert">{formulir.pesan}</p>
		<Isian
			label="Password baru"
			name="password"
			type="password"
			autocomplete="new-password"
			petunjuk="Paling sedikit 12 karakter"
			bind:value={password}
			galat={formulir.errors.password}
		/>
		<button type="submit" disabled={formulir.mengirim}>Simpan password</button>
	</form>
{/if}

{#if selesai}
	<p><a href={ke('/masuk')}>Masuk</a></p>
{:else}
	<p><a href={ke('/lupa-password')}>Minta tautan baru</a></p>
{/if}
