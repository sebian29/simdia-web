<script lang="ts">
	import { ke } from '#lib/alamat.ts';
	import { page } from '$app/state';
</script>

<main>
	<h1>{page.status === 404 ? 'Halaman tidak ditemukan' : 'Terjadi galat'}</h1>
	<p><a href={ke('/')}>Kembali ke beranda</a></p>
</main>

<style>
	main {
		padding: 1.5rem;
	}
</style>
