<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { ambil, api, GalatApi } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { sesi } from '#lib/auth.svelte.ts';
	import { Daftar } from '#lib/daftar.svelte.ts';
	import Formulir from '#lib/komponen/Formulir.svelte';
	import Isian from '#lib/komponen/Isian.svelte';
	import Tabel, { type Kolom } from '#lib/komponen/Tabel.svelte';
	import {
		NAMA_SEMESTER,
		NAMA_STATUS_OPNAME,
		rentangSemester,
		semesterDari,
		type Semester
	} from '#lib/periode.ts';
	import { cabangAktif } from '#lib/pohon.ts';
	import { hariIni } from '#lib/transaksi.ts';
	import { namaUnit } from '#lib/unit.ts';
	import { cekWajib } from '#lib/validasi.ts';

	type Skema = components['schemas'];
	type Opname = Skema['Opname'];

	const sekarang = semesterDari(hariIni());
	let isi = $state({
		unitId: '',
		tahun: String(sekarang.tahun),
		semester: String(sekarang.semester),
		tanggal: hariIni()
	});
	let unit = $state.raw<Skema['Unit'][]>([]);
	let nama = $state.raw<(id: string) => string>((id) => id);
	let galat = $state('');

	const daftar = new Daftar<Opname>((halaman) =>
		ambil(api.GET('/api/opname', { params: { query: { halaman } } }))
	);

	const kolom = $derived<Kolom<Opname>[]>([
		{ judul: 'Tanggal', isi: (o) => o.tanggal },
		{ judul: 'Unit', isi: (o) => nama(o.unitId) },
		{ judul: 'Semester', isi: (o) => `${NAMA_SEMESTER[o.semester]} ${o.tahun}` },
		{ judul: 'Nomor berita acara', isi: (o) => o.nomorBa ?? '' },
		{ judul: 'Status', isi: (o) => NAMA_STATUS_OPNAME[o.status] }
	]);

	async function muatPilihan() {
		galat = '';
		try {
			nama = await namaUnit(sesi.punya('unit:baca'));
			if (!sesi.punya('opname:kelola')) return;
			unit = cabangAktif(await ambil(api.GET('/api/unit')));
			const sendiri = sesi.saya?.peran[0]?.unitId;
			isi.unitId = (unit.find((u) => u.id === sendiri) ?? unit[0])?.id ?? '';
		} catch (sebab) {
			if (!(sebab instanceof GalatApi)) throw sebab;
			galat = `Data unit gagal dimuat: ${sebab.message}`;
		}
	}

	onMount(() => {
		daftar.muat();
		muatPilihan();
	});

	/** Semester yang sudah lewat dihitung per akhir semester; yang berjalan per hari ini. */
	$effect(() => {
		const tahun = Number(isi.tahun);
		if (!/^\d{4}$/.test(isi.tahun)) return;
		const { sampai } = rentangSemester(tahun, Number(isi.semester) as Semester);
		isi.tanggal = sampai < hariIni() ? sampai : hariIni();
	});

	async function buat() {
		const hasil = await ambil(
			api.POST('/api/opname', {
				body: {
					unitId: isi.unitId,
					tahun: Number(isi.tahun),
					semester: Number(isi.semester) as Semester,
					tanggal: isi.tanggal
				}
			})
		);
		await goto(`/opname/${hasil.id}`);
	}
</script>

<svelte:head><title>Stock opname - SIMDIA</title></svelte:head>

<h1>Stock opname</h1>

{#if galat}
	<p role="alert">{galat}</p>
	<button type="button" onclick={muatPilihan}>Coba lagi</button>
{/if}

{#if sesi.punya('opname:kelola')}
	<section class="baru" aria-labelledby="judul-baru">
		<h2 id="judul-baru">Opname baru</h2>
		<p>Draf untuk unit dan semester yang sama akan diganti.</p>
		<Formulir
			periksa={() => ({ unitId: cekWajib(isi.unitId), tanggal: cekWajib(isi.tanggal) })}
			onkirim={buat}
			tombol="Buat opname"
		>
			{#snippet children(errors)}
				<Isian label="Unit kerja" name="unitId" bind:value={isi.unitId} galat={errors.unitId}>
					{#each unit as u (u.id)}<option value={u.id}>{u.nama}</option>{/each}
				</Isian>
				<Isian
					label="Tahun"
					name="tahun"
					inputmode="numeric"
					bind:value={isi.tahun}
					galat={errors.tahun}
				/>
				<Isian
					label="Semester"
					name="semester"
					bind:value={isi.semester}
					galat={errors.semester}
				>
					<option value="1">{NAMA_SEMESTER[1]}</option>
					<option value="2">{NAMA_SEMESTER[2]}</option>
				</Isian>
				<Isian
					label="Tanggal opname"
					name="tanggal"
					type="date"
					max={hariIni()}
					bind:value={isi.tanggal}
					galat={errors.tanggal}
				/>
			{/snippet}
		</Formulir>
	</section>
{/if}

<h2>Daftar opname</h2>

{#snippet rincian(o: Opname)}
	<a href="/opname/{o.id}" aria-label="Rincian opname {nama(o.unitId)} {o.tanggal}">Rincian</a>
{/snippet}

<Tabel
	judul="Daftar opname"
	{kolom}
	data={daftar.data}
	total={daftar.total}
	halaman={daftar.halaman}
	onhalaman={(halaman) => daftar.muat(halaman)}
	memuat={daftar.memuat}
	galat={daftar.galat}
	onulang={() => daftar.muat()}
	kosong="Belum ada stock opname"
	aksi={rincian}
/>

<style>
	.baru {
		max-width: 32rem;
		margin-bottom: 2rem;
	}
</style>
