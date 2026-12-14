<script lang="ts">
	import { identitas } from '#lib/identitas.svelte.ts';
	import { onMount } from 'svelte';
	import { ambil, api, GalatApi } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { sesi } from '#lib/auth.svelte.ts';
	import { Daftar, semuaBaris } from '#lib/daftar.svelte.ts';
	import Dialog from '#lib/komponen/Dialog.svelte';
	import Formulir from '#lib/komponen/Formulir.svelte';
	import Isian from '#lib/komponen/Isian.svelte';
	import KepalaHalaman from '#lib/komponen/KepalaHalaman.svelte';
	import Tabel, { type Kolom } from '#lib/komponen/Tabel.svelte';
	import { NAMA_SEMESTER, semesterBerakhirTerakhir, type Semester } from '#lib/periode.ts';
	import { hariIni } from '#lib/transaksi.ts';
	import { namaUnit } from '#lib/unit.ts';
	import { cekWajib } from '#lib/validasi.ts';

	type Skema = components['schemas'];
	type Baris = Skema['Periode'] & { id: string };

	const berakhir = semesterBerakhirTerakhir(hariIni());
	let isi = $state({
		unitId: '',
		tahun: String(berakhir.tahun),
		semester: String(berakhir.semester)
	});
	let unit = $state.raw<Skema['Unit'][]>([]);
	let nama = $state.raw<(id: string) => string>((id) => id);
	let galat = $state('');
	let pesan = $state('');
	/** null bila dialog pembukaan tertutup. */
	let dibuka = $state.raw<Baris | null>(null);
	let alasan = $state('');

	const daftar = new Daftar<Baris>(async () => {
		const data = await semuaBaris((query) =>
			ambil(api.GET('/api/periode', { params: { query } }))
		);
		return data.map((p) => ({ ...p, id: `${p.unitId}:${p.tahun}:${p.semester}` }));
	});

	const semester = (p: { tahun: number; semester: Semester }) =>
		`${NAMA_SEMESTER[p.semester]} ${p.tahun}`;

	const kolom = $derived<Kolom<Baris>[]>([
		{ judul: 'Unit', saring: 'pilihan', isi: (p) => nama(p.unitId) },
		{ judul: 'Semester', saring: 'pilihan', isi: semester },
		{
			judul: 'Status',
			saring: 'pilihan',
			isi: (p) => (p.status === 'TERTUTUP' ? 'Tertutup' : 'Terbuka'),
			nada: (p) => (p.status === 'TERTUTUP' ? 'netral' : 'baik')
		},
		{
			judul: 'Ditutup pada',
			isi: (p) =>
				p.ditutupPada
					? new Date(p.ditutupPada).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })
					: ''
		}
	]);

	async function muatPilihan() {
		galat = '';
		try {
			nama = await namaUnit(sesi.punya('unit:baca'));
			unit = await ambil(api.GET('/api/unit'));
			isi.unitId = unit[0]?.id ?? '';
		} catch (sebab) {
			if (!(sebab instanceof GalatApi)) throw sebab;
			galat = `Data unit gagal dimuat: ${sebab.message}`;
		}
	}

	onMount(() => {
		daftar.muat();
		muatPilihan();
	});

	async function tutup() {
		pesan = '';
		const hasil = await ambil(
			api.POST('/api/periode/tutup', {
				body: {
					unitId: isi.unitId,
					tahun: Number(isi.tahun),
					semester: Number(isi.semester) as Semester
				}
			})
		);
		pesan = `${semester(hasil)} ${nama(hasil.unitId)} ditutup`;
		await daftar.muat();
	}

	async function buka() {
		pesan = '';
		const { unitId, tahun, semester: ke } = dibuka!;
		const hasil = await ambil(
			api.POST('/api/periode/buka', { body: { unitId, tahun, semester: ke, alasan } })
		);
		dibuka = null;
		pesan = `${semester(hasil)} ${nama(hasil.unitId)} dibuka kembali`;
		await daftar.muat();
	}
</script>

<svelte:head><title>Periode - {identitas.nama}</title></svelte:head>

<KepalaHalaman
	judul="Periode"
	uraian="Semester ditutup per unit sesudah berakhir dan stock opname semester itu disahkan. Selama tertutup, transaksi di dalamnya tidak bisa ditambah, dibatalkan, atau berubah nilai."
/>

{#if galat}
	<p role="alert">{galat}</p>
	<button type="button" onclick={muatPilihan}>Coba lagi</button>
{/if}

<section class="form-baris" aria-labelledby="judul-tutup">
	<h2 id="judul-tutup">Tutup semester</h2>
	<Formulir
		periksa={() => ({ unitId: cekWajib(isi.unitId), tahun: cekWajib(isi.tahun) })}
		onkirim={tutup}
		tombol="Tutup semester"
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
			<Isian label="Semester" name="semester" bind:value={isi.semester} galat={errors.semester}>
				<option value="1">{NAMA_SEMESTER[1]}</option>
				<option value="2">{NAMA_SEMESTER[2]}</option>
			</Isian>
		{/snippet}
	</Formulir>
</section>

<p role="status">{pesan}</p>

<h2>Daftar semester</h2>

{#snippet tindakan(p: Baris)}
	{#if p.status === 'TERTUTUP'}
		<button
			type="button"
			aria-label="Buka kembali {semester(p)} {nama(p.unitId)}"
			onclick={() => {
				alasan = '';
				dibuka = p;
			}}
		>
			Buka kembali
		</button>
	{/if}
{/snippet}

<Tabel
	judul="Daftar semester"
	{kolom}
	data={daftar.data}
	memuat={daftar.memuat}
	galat={daftar.galat}
	onulang={() => daftar.muat()}
	kosong="Belum ada semester dengan opname sah"
	aksi={tindakan}
/>

<Dialog judul="Buka kembali semester" terbuka={dibuka !== null} ontutup={() => (dibuka = null)}>
	{#if dibuka}
		<p>{semester(dibuka)} {nama(dibuka.unitId)}</p>
		<Formulir periksa={() => ({ alasan: cekWajib(alasan) })} onkirim={buka} tombol="Ya, buka">
			{#snippet children(errors)}
				<Isian label="Alasan" name="alasan" bind:value={alasan} galat={errors.alasan} />
			{/snippet}
		</Formulir>
	{/if}
</Dialog>

