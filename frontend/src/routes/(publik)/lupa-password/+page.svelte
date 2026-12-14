<script lang="ts">
	import { identitas } from '#lib/identitas.svelte.ts';
	import { ke } from '#lib/alamat.ts';
	import { ambil, api } from '#lib/api/client.ts';
	import { siapkanCsrf } from '#lib/auth.svelte.ts';
	import { Formulir } from '#lib/formulir.svelte.ts';
	import Isian from '#lib/komponen/Isian.svelte';
	import { cekEmail } from '#lib/validasi.ts';

	const formulir = new Formulir();
	let email = $state('');
	let terkirim = $state(false);

	async function minta() {
		await siapkanCsrf();
		await ambil(api.POST('/api/auth/lupa-password', { body: { email } }));
		terkirim = true;
	}
</script>

<svelte:head><title>Lupa password - {identitas.nama}</title></svelte:head>

<h1>Lupa password</h1>

<p role="status">
	{terkirim
		? 'Jika email terdaftar, tautan reset sudah dikirim ke email tersebut. Tautan berlaku 30 menit.'
		: ''}
</p>

{#if !terkirim}
	<form
		novalidate
		onsubmit={(event) => formulir.kirim(event, { email: cekEmail(email) }, minta)}
	>
		<p role="alert">{formulir.pesan}</p>
		<Isian
			label="Email"
			name="email"
			type="email"
			autocomplete="email"
			bind:value={email}
			galat={formulir.errors.email}
		/>
		<button type="submit" disabled={formulir.mengirim}>Kirim tautan reset</button>
	</form>
{/if}

<p><a href={ke('/masuk')}>Kembali ke halaman masuk</a></p>
