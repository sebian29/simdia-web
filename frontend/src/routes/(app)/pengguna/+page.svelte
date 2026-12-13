<script lang="ts">
	import { onMount } from 'svelte';
	import { ambil, api, GalatApi } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { sesi } from '#lib/auth.svelte.ts';
	import { Daftar } from '#lib/daftar.svelte.ts';
	import Dialog from '#lib/komponen/Dialog.svelte';
	import Formulir from '#lib/komponen/Formulir.svelte';
	import Isian from '#lib/komponen/Isian.svelte';
	import Tabel, { type Kolom } from '#lib/komponen/Tabel.svelte';

	type Pengguna = components['schemas']['Pengguna'];
	type Jenis = 'setujui' | 'tolak' | 'nonaktifkan' | 'peran';
	type BarisPeran = { kunci: string; kode: string; unitId: string };

	const STATUS: Record<components['schemas']['StatusPengguna'], string> = {
		MENUNGGU: 'Menunggu',
		AKTIF: 'Aktif',
		DITOLAK: 'Ditolak',
		NONAKTIF: 'Nonaktif'
	};

	const JUDUL: Record<Jenis, string> = {
		setujui: 'Setujui',
		tolak: 'Tolak pendaftaran',
		nonaktifkan: 'Nonaktifkan',
		peran: 'Ubah peran'
	};

	let cari = $state('');
	let kataDicari = '';
	const daftar = new Daftar<Pengguna>((halaman) =>
		ambil(api.GET('/api/pengguna', { params: { query: { halaman, cari: kataDicari } } }))
	);

	let peran = $state<components['schemas']['Peran'][]>([]);
	let unit = $state<components['schemas']['Unit'][]>([]);
	let galatPilihan = $state('');

	let aksi = $state<{ jenis: Jenis; akun: Pengguna } | null>(null);
	let persetujuan = $state({ peran: '', unitId: '' });
	let barisPeran = $state<BarisPeran[]>([]);

	const namaPeran = (kode: string) => peran.find((p) => p.kode === kode)?.nama ?? kode;

	const kolom: Kolom<Pengguna>[] = [
		{ judul: 'Nama', isi: (p) => p.nama },
		{ judul: 'NIP', isi: (p) => p.nip },
		{ judul: 'Email', isi: (p) => p.email },
		{ judul: 'Unit kerja', isi: (p) => p.unitNama },
		{ judul: 'Status', isi: (p) => STATUS[p.status] },
		{
			judul: 'Peran',
			isi: (p) => p.peran.map((r) => `${namaPeran(r.kode)} (${r.unitNama})`).join(', ') || '-'
		}
	];

	async function muatPilihan() {
		try {
			const [halamanPeran, daftarUnit] = await Promise.all([
				ambil(api.GET('/api/peran', { params: { query: { ukuran: 100 } } })),
				sesi.punya('unit:baca') ? ambil(api.GET('/api/unit')) : []
			]);
			peran = halamanPeran.data;
			unit = daftarUnit.filter((u) => u.aktif);
		} catch (galat) {
			if (!(galat instanceof GalatApi)) throw galat;
			galatPilihan = `Pilihan peran dan unit gagal dimuat: ${galat.message}. Muat ulang halaman.`;
		}
	}

	onMount(() => {
		daftar.muat();
		muatPilihan();
	});

	const barisBaru = (kode = '', unitId = ''): BarisPeran => ({
		kunci: crypto.randomUUID(),
		kode,
		unitId
	});

	function buka(jenis: Jenis, akun: Pengguna) {
		persetujuan = { peran: '', unitId: akun.unitId };
		barisPeran = akun.peran.map((r) => barisBaru(r.kode, r.unitId));
		aksi = { jenis, akun };
	}

	const tutup = () => (aksi = null);

	function periksa(): Record<string, string | null> {
		const wajib = (isi: string, pesan: string) => (isi ? null : pesan);
		if (aksi?.jenis === 'setujui') {
			return {
				peran: wajib(persetujuan.peran, 'Pilih peran'),
				unitId: wajib(persetujuan.unitId, 'Pilih unit kerja')
			};
		}
		if (aksi?.jenis !== 'peran') return {};
		return Object.fromEntries(
			barisPeran.flatMap((b, i) => [
				[`peran[${i}].kode`, wajib(b.kode, 'Pilih peran')],
				[`peran[${i}].unitId`, wajib(b.unitId, 'Pilih unit kerja')]
			])
		);
	}

	async function kirim() {
		const ini = aksi!;
		const path = { id: ini.akun.id };
		if (ini.jenis === 'setujui') {
			await ambil(api.POST('/api/pengguna/{id}/setujui', { params: { path }, body: persetujuan }));
		} else if (ini.jenis === 'tolak') {
			await ambil(api.POST('/api/pengguna/{id}/tolak', { params: { path } }));
		} else if (ini.jenis === 'nonaktifkan') {
			await ambil(api.POST('/api/pengguna/{id}/nonaktifkan', { params: { path } }));
		} else {
			const body = { peran: barisPeran.map(({ kode, unitId }) => ({ kode, unitId })) };
			await ambil(api.PUT('/api/pengguna/{id}/peran', { params: { path }, body }));
		}
		// Perubahan atas akun sendiri mengubah hak sesi ini.
		if (ini.akun.id === sesi.saya?.id) await sesi.muat();
		await daftar.muat();
		if (aksi === ini) tutup();
	}
</script>

<svelte:head><title>Pengguna - SIMDIA</title></svelte:head>

<h1>Pengguna</h1>

<form
	class="cari"
	role="search"
	onsubmit={(event) => {
		event.preventDefault();
		kataDicari = cari.trim();
		daftar.muat(1);
	}}
>
	<Isian label="Cari nama, NIP, email, atau unit" name="cari" opsional bind:value={cari} />
	<button type="submit">Cari</button>
</form>

<p role="alert">{galatPilihan}</p>

<Tabel
	judul="Daftar pengguna"
	{kolom}
	data={daftar.data}
	total={daftar.total}
	halaman={daftar.halaman}
	onhalaman={(halaman) => daftar.muat(halaman)}
	memuat={daftar.memuat}
	galat={daftar.galat}
	onulang={() => daftar.muat()}
	kosong="Tidak ada pengguna yang cocok"
	aksi={sesi.punya('pengguna:kelola') ? tindakan : undefined}
/>

{#snippet tombol(jenis: Jenis, label: string, akun: Pengguna)}
	<button type="button" aria-label="{label} {akun.nama}" onclick={() => buka(jenis, akun)}>
		{label}
	</button>
{/snippet}

{#snippet tindakan(akun: Pengguna)}
	{#if akun.status === 'MENUNGGU'}
		{@render tombol('setujui', 'Setujui', akun)}
		{@render tombol('tolak', 'Tolak', akun)}
	{:else if akun.status === 'AKTIF'}
		{@render tombol('peran', 'Ubah peran', akun)}
		{@render tombol('nonaktifkan', 'Nonaktifkan', akun)}
	{/if}
{/snippet}

{#snippet pilihanPeran()}
	<option value="">Pilih peran</option>
	{#each peran as p (p.id)}
		<option value={p.kode}>{p.nama}</option>
	{/each}
{/snippet}

{#snippet pilihanUnit()}
	<option value="">Pilih unit kerja</option>
	{#each unit as u (u.id)}
		<option value={u.id}>{u.nama}</option>
	{/each}
{/snippet}

<Dialog
	judul={aksi ? `${JUDUL[aksi.jenis]} ${aksi.akun.nama}` : ''}
	terbuka={aksi !== null}
	ontutup={tutup}
>
	{#if aksi}
		<Formulir
			{periksa}
			onkirim={kirim}
			onbatal={tutup}
			tombol={aksi.jenis === 'peran' ? 'Simpan' : aksi.jenis === 'tolak' ? 'Tolak' : JUDUL[aksi.jenis]}
		>
			{#snippet children(errors)}
				{#if aksi?.jenis === 'setujui'}
					<p>{aksi.akun.email}, NIP {aksi.akun.nip}, mendaftar di {aksi.akun.unitNama}.</p>
					<Isian label="Peran" name="peran" bind:value={persetujuan.peran} galat={errors.peran}>
						{@render pilihanPeran()}
					</Isian>
					<Isian
						label="Unit kerja"
						name="unitId"
						bind:value={persetujuan.unitId}
						galat={errors.unitId}
					>
						{@render pilihanUnit()}
					</Isian>
				{:else if aksi?.jenis === 'tolak'}
					<p>Pendaftaran {aksi.akun.email} ditolak dan akunnya tidak bisa dipakai masuk.</p>
				{:else if aksi?.jenis === 'nonaktifkan'}
					<p>{aksi.akun.email} tidak bisa masuk lagi dan sesinya diakhiri.</p>
				{:else}
					{#each barisPeran as baris, i (baris.kunci)}
						<fieldset>
							<legend>Peran {i + 1}</legend>
							<Isian
								label="Peran"
								name="peran[{i}].kode"
								bind:value={baris.kode}
								galat={errors[`peran[${i}].kode`]}
							>
								{@render pilihanPeran()}
							</Isian>
							<Isian
								label="Unit kerja"
								name="peran[{i}].unitId"
								bind:value={baris.unitId}
								galat={errors[`peran[${i}].unitId`]}
							>
								{@render pilihanUnit()}
							</Isian>
							<button type="button" onclick={() => barisPeran.splice(i, 1)}>
								Hapus peran {i + 1}
							</button>
						</fieldset>
					{:else}
						<p>Akun ini tidak akan memiliki peran.</p>
					{/each}
					<button type="button" onclick={() => barisPeran.push(barisBaru())}>Tambah peran</button>
				{/if}
			{/snippet}
		</Formulir>
	{/if}
</Dialog>

<style>
	.cari {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: 0.5rem;
		max-width: 32rem;
	}

	.cari :global(.isian) {
		flex: 1 1 14rem;
		margin: 0;
	}

	[role='alert'] {
		color: #a4000f;
	}

	fieldset {
		margin: 0 0 1rem;
		border: 1px solid #c4c4c4;
	}
</style>
