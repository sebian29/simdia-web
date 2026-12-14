<script lang="ts">
	import { identitas } from '#lib/identitas.svelte.ts';
	import { ke } from '#lib/alamat.ts';
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import {
		angkaAmbigu,
		bagiBiaya,
		dariSen,
		keDesimal,
		keSen,
		rupiah,
		tulisJumlah
	} from '#lib/angka.ts';
	import { ambil, api, GalatApi } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { sesi } from '#lib/auth.svelte.ts';
	import { semuaBaris } from '#lib/daftar.svelte.ts';
	import BarisBarang, { type HitunganBaris, type IsianBaris, type PosisiStok } from '#lib/komponen/BarisBarang.svelte';
	import BiayaPerolehan, { type IsianBiaya } from '#lib/komponen/BiayaPerolehan.svelte';
	import Formulir from '#lib/komponen/Formulir.svelte';
	import Isian from '#lib/komponen/Isian.svelte';
	import {
		adalahMasuk,
		berbiaya,
		hariIni,
		LABEL_JENIS,
		nilaiHarga,
		qtyDasar,
		salahTandaBagian,
		totalBiaya,
		type JenisBiaya,
		type JenisTransaksi
	} from '#lib/transaksi.ts';
	import { cabangAktif } from '#lib/pohon.ts';
	import { cekWajib } from '#lib/validasi.ts';
	import KepalaHalaman from '#lib/komponen/KepalaHalaman.svelte';

	type Skema = components['schemas'];

	const barisBaru = (): IsianBaris => ({
		kunci: crypto.randomUUID(),
		barangId: '',
		satuan: '',
		qty: '',
		harga: '',
		asalItemId: '',
		bagian: ''
	});

	let jenis = $state<string>('PEMBELIAN');
	let kepala = $state({
		tanggal: hariIni(),
		unitId: '',
		unitTujuanId: '',
		penerima: '',
		nomorDokumen: '',
		sumber: '',
		keterangan: '',
		namaDokumen: '',
		sppbNomor: '',
		sppbTanggal: '',
		statusPenggunaan: ''
	});
	let baris = $state<IsianBaris[]>([barisBaru()]);
	let biaya = $state<IsianBiaya>({
		ONGKOS_KIRIM: '',
		ADMIN: '',
		PAJAK: '',
		LAINNYA: '',
		POTONGAN: ''
	});
	let keteranganBiaya = $state('');
	let manual = $state(false);
	/** Sekali per isian: kiriman ulang dari formulir ini tidak mencatat dua kali. */
	const kunci = crypto.randomUUID();

	let jenisDipilih = $derived(jenis as JenisTransaksi);
	let masuk = $derived(adalahMasuk(jenisDipilih));
	let denganBiaya = $derived(berbiaya(jenisDipilih));
	let koreksi = $derived(jenis === 'KOREKSI_TAMBAH');
	let pakaiTujuan = $derived(jenis === 'PENYALURAN' || jenis === 'TRANSFER');

	let unit = $state.raw<Skema['Unit'][]>([]);
	let tujuan = $state.raw<Skema['UnitRingkas'][]>([]);
	let daftarBarang = $state.raw<Skema['Barang'][]>([]);
	let penyaluran = $state.raw<Skema['Transaksi'][] | null>(null);
	let siap = $state(false);
	let galatMuat = $state('');

	async function muat<T>(kerja: () => Promise<T>): Promise<T | undefined> {
		galatMuat = '';
		try {
			return await kerja();
		} catch (sebab) {
			if (!(sebab instanceof GalatApi)) throw sebab;
			galatMuat = `Data formulir gagal dimuat: ${sebab.message}`;
		}
	}

	async function muatPilihan() {
		await muat(async () => {
			const [semuaUnit, publik, barang] = await Promise.all([
				ambil(api.GET('/api/unit')),
				ambil(api.GET('/api/publik/unit')),
				semuaBaris((query) => ambil(api.GET('/api/barang', { params: { query } })))
			]);
			unit = cabangAktif(semuaUnit);
			tujuan = publik;
			daftarBarang = barang;
			const sendiri = sesi.saya?.peran[0]?.unitId;
			kepala.unitId = (unit.find((u) => u.id === sendiri) ?? unit[0])?.id ?? '';
			siap = true;
		});
	}

	onMount(() => {
		if (sesi.punya('transaksi:buat')) muatPilihan();
	});

	// Daftar penyaluran asal baru diperlukan untuk koreksi tambah.
	let memuatPenyaluran = false;
	$effect(() => {
		if (!koreksi || penyaluran || memuatPenyaluran) return;
		memuatPenyaluran = true;
		muat(() => semuaBaris((query) => ambil(api.GET('/api/transaksi', { params: { query } }))))
			.then((semua) => {
				penyaluran = semua?.filter((t) => t.status === 'AKTIF' && t.jenis === 'PENYALURAN') ?? null;
			})
			.finally(() => (memuatPenyaluran = false));
	});

	let opsiAsal = $derived(
		penyaluran
			?.filter((t) => t.unitId === kepala.unitId && t.tanggal <= kepala.tanggal)
			.flatMap((t) =>
				t.item.map((i) => ({
					id: i.id,
					barangId: i.barangId,
					label: `${t.nomorDokumen}, ${t.tanggal}: ${tulisJumlah(i.qtyDasar)} ${i.satuanDasar}, ${rupiah(i.nilai)}`
				}))
			) ?? null
	);

	// Sisa stok untuk pengeluaran; dimuat ulang saat unit atau tanggal diganti.
	let sisa = $state.raw<Omit<PosisiStok, 'diminta'> | null>(null);
	let permintaanStok = 0;
	const muatStok = (unitId: string, tanggal: string) =>
		semuaBaris((query) =>
			ambil(api.GET('/api/stok', { params: { query: { ...query, unitId, tanggal } } }))
		).then((baris) => new Map(baris.map((s) => [s.barangId, s])));

	$effect(() => {
		const { unitId, tanggal } = kepala;
		const nomor = ++permintaanStok;
		sisa = null;
		if (masuk || !unitId || !tanggal) return;
		const mundur = tanggal < hariIni();
		muat(async () => {
			const padaTanggal = await muatStok(unitId, tanggal);
			const kini = mundur ? await muatStok(unitId, hariIni()) : padaTanggal;
			// Jawaban untuk pilihan lama dibuang.
			if (nomor === permintaanStok) sisa = { tanggal, mundur, padaTanggal, kini };
		});
	});

	/** Teks isian menjadi seperseratus; null bila bukan angka. */
	const angka = (isian: string) => {
		const desimal = keDesimal(isian);
		return desimal === null ? null : keSen(desimal);
	};
	const aman = (n: number) => (Number.isSafeInteger(n) ? n : null);
	/** Bagian manual yang kosong, termasuk hanya spasi, berarti nol; dipakai periksa dan kiriman. */
	const bagianIsian = (b: IsianBaris) => b.bagian.trim() || '0';

	const faktor = (b: IsianBaris) => {
		const barang = daftarBarang.find((x) => x.id === b.barangId);
		if (b.satuan === barang?.satuanDasar) return 100;
		const konversi = barang?.satuan.find((s) => s.satuan === b.satuan);
		return konversi ? keSen(konversi.faktor) : null;
	};

	const jenisBiaya = (): JenisBiaya[] => Object.keys(biaya) as JenisBiaya[];

	let hitungan = $derived.by(() => {
		const dasar = baris.map((b) => {
			const qty = angka(b.qty);
			const f = faktor(b);
			const harga = masuk && !(koreksi && b.asalItemId) ? angka(b.harga) : null;
			return {
				qtyDasar: qty !== null && qty > 0 && f ? qtyDasar(qty, f) : null,
				nilaiHarga:
					qty !== null && qty > 0 && harga !== null && harga >= 0 ? nilaiHarga(qty, harga) : null
			};
		});
		const totalBiayaDokumen = denganBiaya
			? aman(totalBiaya(jenisBiaya().map((j) => ({ jenis: j, nilai: angka(biaya[j]) ?? 0 }))))
			: 0;
		const harga = dasar.map((d) => d.nilaiHarga);
		const lengkap = harga.every((h) => h !== null);
		let bagian: (number | null)[];
		if (!denganBiaya) bagian = baris.map(() => 0);
		else if (manual) bagian = baris.map((b) => angka(bagianIsian(b)));
		else if (lengkap && totalBiayaDokumen !== null && aman(harga.reduce((a, b) => a! + b!, 0)!) !== null) {
			bagian = bagiBiaya(harga as number[], totalBiayaDokumen);
		} else bagian = baris.map(() => null);

		const hasil: HitunganBaris[] = dasar.map((d, i) => ({
			...d,
			biayaDibagi: bagian[i],
			nilai:
				d.nilaiHarga !== null && bagian[i] !== null ? aman(d.nilaiHarga + bagian[i]) : null
		}));
		return {
			baris: hasil,
			biaya: totalBiayaDokumen,
			sisa:
				totalBiayaDokumen === null
					? null
					: aman(totalBiayaDokumen - bagian.reduce<number>((a, b) => a + (b ?? 0), 0)),
			total: hasil.every((h) => h.nilai !== null && h.nilai >= 0)
				? aman(hasil.reduce((a, h) => a + h.nilai!, 0))
				: null
		};
	});

	let stok = $derived.by((): PosisiStok | null => {
		if (!sisa) return null;
		const diminta = new Map<string, number>();
		baris.forEach((b, i) => {
			const qty = hitungan.baris[i].qtyDasar ?? 0;
			diminta.set(b.barangId, (diminta.get(b.barangId) ?? 0) + qty);
		});
		return { ...sisa, diminta };
	});

	/** Pembagian manual dimulai dari pembagian otomatis yang sedang tampil. */
	function aturManual(nyala: boolean) {
		if (nyala) {
			baris.forEach((b, i) => {
				const bagian = hitungan.baris[i].biayaDibagi;
				b.bagian = bagian === null ? '' : dariSen(bagian).replace('.', ',');
			});
		}
		manual = nyala;
	}

	const tidakNegatif = (isian: string) => (angka(isian) ?? -1) >= 0;

	function periksa(): Record<string, string | null> {
		const errors: Record<string, string | null> = {
			tanggal: cekWajib(kepala.tanggal),
			unitId: cekWajib(kepala.unitId),
			nomorDokumen: cekWajib(kepala.nomorDokumen),
			unitTujuanId:
				jenis === 'TRANSFER' && !kepala.unitTujuanId ? 'Pilih unit tujuan' : null,
			penerima:
				jenis === 'PENYALURAN' && !kepala.penerima.trim() && !kepala.unitTujuanId
					? 'Isi penerima atau pilih unit tujuan'
					: null
		};
		baris.forEach((b, i) => {
			const jalur = (nama: string) => `item[${i}].${nama}`;
			const qty = angka(b.qty);
			const hargaWajib = masuk && !koreksi;
			const hargaDiisi = masuk && !(koreksi && b.asalItemId) && !!b.harga.trim();
			errors[jalur('barangId')] = b.barangId ? null : 'Pilih barang';
			errors[jalur('qty')] =
				angkaAmbigu(b.qty) ??
				(qty === null || qty <= 0
					? 'Angka lebih dari nol, paling banyak dua desimal'
					: b.barangId && hitungan.baris[i].qtyDasar === null
						? 'Jumlah dalam satuan dasar harus paling banyak dua angka desimal'
						: null);
			errors[jalur('hargaSatuan')] =
				(hargaWajib && !b.harga.trim()) || (hargaDiisi && !tidakNegatif(b.harga))
					? (angkaAmbigu(b.harga) ?? 'Isi harga, angka nol atau lebih')
					: null;
			if (denganBiaya && manual) {
				const bagian = angka(bagianIsian(b));
				errors[jalur('biayaDibagi')] =
					angkaAmbigu(b.bagian) ??
					(bagian === null ? 'Bukan angka' : salahTandaBagian(bagian, hitungan.biaya ?? 0));
			}
		});
		if (denganBiaya) {
			for (const j of jenisBiaya()) {
				errors[`biaya.${j}`] =
					biaya[j].trim() && !tidakNegatif(biaya[j])
						? (angkaAmbigu(biaya[j]) ?? 'Angka nol atau lebih')
						: null;
			}
			errors.biaya =
				manual && hitungan.sisa !== 0
					? 'Pembagian belum sama dengan total biaya'
					: hitungan.baris.some((h) => (h.nilai ?? 0) < 0)
						? 'Potongan membuat nilai barang menjadi negatif'
						: null;
		}
		return errors;
	}

	/** Isian yang hanya dicetak pada laporan; yang kosong atau tidak relevan tidak dikirim. */
	function tambahanLaporan() {
		const { namaDokumen, sppbNomor, sppbTanggal, statusPenggunaan } = kepala;
		const isi = {
			namaDokumen,
			...(jenis === 'PENYALURAN' && { sppbNomor, sppbTanggal }),
			...(jenis === 'RUSAK_USANG' && { statusPenggunaan })
		};
		return Object.fromEntries(Object.entries(isi).filter(([, nilai]) => nilai));
	}

	function susun(): Skema['TransaksiInput'] {
		const { tanggal, unitId, unitTujuanId, penerima, nomorDokumen, sumber, keterangan } = kepala;
		return {
			jenis: jenisDipilih,
			tanggal,
			unitId,
			nomorDokumen,
			...(masuk && sumber ? { sumber } : {}),
			...(keterangan ? { keterangan } : {}),
			...(pakaiTujuan && unitTujuanId ? { unitTujuanId } : {}),
			...(jenis === 'PENYALURAN' && penerima ? { penerima } : {}),
			...tambahanLaporan(),
			item: baris.map((b) => {
				const asal = koreksi ? b.asalItemId : '';
				return {
					barangId: b.barangId,
					satuan: b.satuan,
					qty: keDesimal(b.qty)!,
					...(masuk && !asal && b.harga.trim() ? { hargaSatuan: keDesimal(b.harga)! } : {}),
					...(denganBiaya && manual ? { biayaDibagi: keDesimal(bagianIsian(b))! } : {}),
					...(asal ? { asalItemId: asal } : {})
				};
			}),
			biaya: denganBiaya
				? jenisBiaya()
						.filter((j) => angka(biaya[j]))
						.map((j) => ({
							jenis: j,
							nilai: keDesimal(biaya[j])!,
							...(j === 'LAINNYA' && keteranganBiaya ? { keterangan: keteranganBiaya } : {})
						}))
				: []
		};
	}

	async function simpan() {
		const hasil = await ambil(
			api.POST('/api/transaksi', {
				params: { header: { 'Idempotency-Key': kunci } },
				body: susun()
			})
		);
		await goto(ke(`/transaksi/${hasil.id}`));
	}
</script>

<svelte:head><title>Transaksi baru - {identitas.nama}</title></svelte:head>

<KepalaHalaman judul="Transaksi baru" induk={{ href: '/transaksi', label: 'Daftar transaksi' }} />

{#if !sesi.punya('transaksi:buat')}
	<p role="alert">Anda tidak berhak mencatat transaksi.</p>
{:else}
	{#if galatMuat}
		<p role="alert">{galatMuat}</p>
		{#if !siap}<button type="button" onclick={muatPilihan}>Coba lagi</button>{/if}
	{:else if !siap}
		<p role="status">Memuat data...</p>
	{/if}

	{#if siap}
		<div class="formulir">
			<Formulir {periksa} onkirim={simpan} lengket>
				{#snippet kaki()}
					<span>{baris.length} baris barang</span>
					{#if masuk}
						<span data-testid="total" class="total">
							{hitungan.total === null ? 'Total belum lengkap' : `Total ${rupiah(dariSen(hitungan.total))}`}
						</span>
					{:else}
						<span>Nilai dihitung dari harga beli (FIFO) saat disimpan.</span>
					{/if}
				{/snippet}
				{#snippet children(errors)}
					<section class="kartu" aria-labelledby="bagian-dokumen">
					<h2 id="bagian-dokumen">Dokumen</h2>
					<div class="kolom">
						<Isian label="Jenis transaksi" name="jenis" bind:value={jenis}>
							{#each Object.entries(LABEL_JENIS) as [kode, label] (kode)}
								<option value={kode}>{label}</option>
							{/each}
						</Isian>
						<Isian
							label="Tanggal"
							name="tanggal"
							type="date"
							max={hariIni()}
							bind:value={kepala.tanggal}
							galat={errors.tanggal}
						/>
						<Isian label="Unit kerja" name="unitId" bind:value={kepala.unitId} galat={errors.unitId}>
							{#each unit as u (u.id)}
								<option value={u.id}>{u.kodeLokasi} {u.nama}</option>
							{/each}
						</Isian>
						{#if pakaiTujuan}
							<Isian
								label="Unit tujuan"
								name="unitTujuanId"
								opsional={jenis !== 'TRANSFER'}
								bind:value={kepala.unitTujuanId}
								galat={errors.unitTujuanId}
							>
								<option value="">Tidak ada</option>
								{#each tujuan.filter((u) => u.id !== kepala.unitId) as u (u.id)}
									<option value={u.id}>{u.nama}</option>
								{/each}
							</Isian>
						{/if}
						{#if jenis === 'PENYALURAN'}
							<Isian
								label="Penerima"
								name="penerima"
								opsional
								bind:value={kepala.penerima}
								galat={errors.penerima}
							/>
						{/if}
						<Isian
							label="Nomor dokumen"
							name="nomorDokumen"
							petunjuk={jenis === 'PENYALURAN'
								? 'Nomor berita acara serah terima (BAST)'
								: jenis === 'RUSAK_USANG'
									? 'Nomor berita acara perubahan fisik'
									: undefined}
							bind:value={kepala.nomorDokumen}
							galat={errors.nomorDokumen}
						/>
						{#if masuk}
							<Isian label="Sumber (toko atau pemberi)" name="sumber" opsional bind:value={kepala.sumber} />
						{/if}
						<Isian
							label="Nama dokumen"
							name="namaDokumen"
							opsional
							petunjuk="Misalnya Kuitansi, Faktur, atau BAST"
							bind:value={kepala.namaDokumen}
						/>
						{#if jenis === 'PENYALURAN'}
							<Isian label="Nomor SPPB" name="sppbNomor" opsional bind:value={kepala.sppbNomor} />
							<Isian
								label="Tanggal SPPB"
								name="sppbTanggal"
								type="date"
								opsional
								max={hariIni()}
								bind:value={kepala.sppbTanggal}
								galat={errors.sppbTanggal}
							/>
						{/if}
						{#if jenis === 'RUSAK_USANG'}
							<Isian
								label="Status penggunaan"
								name="statusPenggunaan"
								opsional
								bind:value={kepala.statusPenggunaan}
							/>
						{/if}
						<Isian label="Keterangan" name="keterangan" opsional bind:value={kepala.keterangan} />
					</div>
					</section>

					<section aria-labelledby="bagian-barang">
					<h2 id="bagian-barang">Barang</h2>

					{#each baris as b, i (b.kunci)}
						<BarisBarang
							nomor={i + 1}
							bind:baris={baris[i]}
							jenis={jenisDipilih}
							{daftarBarang}
							{opsiAsal}
							{manual}
							{stok}
							hitungan={hitungan.baris[i]}
							galat={(isian) => errors[`item[${i}].${isian}`]}
							onhapus={baris.length > 1 ? () => baris.splice(i, 1) : undefined}
						/>
					{/each}
					<p>
						<button type="button" onclick={() => baris.push(barisBaru())}>Tambah baris</button>
					</p>
					</section>

					{#if denganBiaya}
						<BiayaPerolehan
							bind:biaya
							bind:keterangan={keteranganBiaya}
							{manual}
							onmanual={aturManual}
							total={hitungan.biaya}
							sisa={hitungan.sisa}
							{errors}
						/>
					{/if}
				{/snippet}
			</Formulir>
		</div>
	{/if}
{/if}

<style>
	.formulir {
		max-width: 72rem;
	}

	.formulir :global(form) {
		max-width: none;
		padding: 0;
		background: none;
		border: 0;
		box-shadow: none;
	}

	section {
		margin-bottom: 1.25rem;
	}

	h2 {
		margin: 0 0 0.75rem;
		font-size: 1rem;
	}

	.formulir :global(fieldset) {
		margin: 0 0 1rem;
	}

	.kolom {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		gap: 0 0.75rem;
	}

	.kolom > :global(*) {
		flex: 1 1 16rem;
		max-width: 24rem;
		min-width: 0;
	}

	.total {
		font-size: 1.25rem;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}
</style>
