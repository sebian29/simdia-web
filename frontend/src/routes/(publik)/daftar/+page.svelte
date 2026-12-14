<script lang="ts">
	import { identitas } from '#lib/identitas.svelte.ts';
	import { ke } from '#lib/alamat.ts';
	import { onMount } from 'svelte';
	import { ambil, api, GalatApi } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { siapkanCsrf } from '#lib/auth.svelte.ts';
	import { Formulir } from '#lib/formulir.svelte.ts';
	import Isian from '#lib/komponen/Isian.svelte';
	import { cekEmail, cekNip, cekPassword, cekWajib } from '#lib/validasi.ts';

	const formulir = new Formulir();
	let isian = $state({ nama: '', nip: '', email: '', unitId: '', password: '' });
	let unit = $state<components['schemas']['UnitRingkas'][]>([]);
	let terkirim = $state(false);

	onMount(async () => {
		try {
			unit = await ambil(api.GET('/api/publik/unit'));
		} catch (galat) {
			if (!(galat instanceof GalatApi)) throw galat;
			formulir.pesan = `Daftar unit kerja gagal dimuat: ${galat.message}. Muat ulang halaman.`;
		}
	});

	async function daftar() {
		await siapkanCsrf();
		await ambil(api.POST('/api/auth/register', { body: isian }));
		terkirim = true;
	}
</script>

<svelte:head><title>Daftar - {identitas.nama}</title></svelte:head>

<h1>Daftar akun</h1>

<p role="status">
	{terkirim ? 'Pendaftaran diterima. Akun menunggu persetujuan administrator.' : ''}
</p>

{#if !terkirim}
	<form
		novalidate
		onsubmit={(event) =>
			formulir.kirim(
				event,
				{
					nama: cekWajib(isian.nama),
					nip: cekNip(isian.nip),
					email: cekEmail(isian.email),
					unitId: isian.unitId ? null : 'Pilih unit kerja',
					password: cekPassword(isian.password)
				},
				daftar
			)}
	>
		<p role="alert">{formulir.pesan}</p>
		<Isian
			label="Nama lengkap"
			name="nama"
			autocomplete="name"
			bind:value={isian.nama}
			galat={formulir.errors.nama}
		/>
		<Isian
			label="NIP"
			name="nip"
			inputmode="numeric"
			petunjuk="18 digit tanpa spasi"
			bind:value={isian.nip}
			galat={formulir.errors.nip}
		/>
		<Isian
			label="Email"
			name="email"
			type="email"
			autocomplete="email"
			bind:value={isian.email}
			galat={formulir.errors.email}
		/>
		<Isian label="Unit kerja" name="unitId" bind:value={isian.unitId} galat={formulir.errors.unitId}>
			<option value="">Pilih unit kerja</option>
			{#each unit as u (u.id)}
				<option value={u.id}>{u.nama}</option>
			{/each}
		</Isian>
		<Isian
			label="Password"
			name="password"
			type="password"
			autocomplete="new-password"
			petunjuk="Paling sedikit 12 karakter"
			bind:value={isian.password}
			galat={formulir.errors.password}
		/>
		<button type="submit" disabled={formulir.mengirim}>Daftar</button>
	</form>
{/if}

<p>Sudah punya akun? <a href={ke('/masuk')}>Masuk</a></p>
