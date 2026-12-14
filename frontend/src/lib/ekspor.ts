/** Membuat berkas Excel dan PDF di browser. Pustakanya baru diunduh saat dipakai. */
import type { CellInput } from 'jspdf-autotable';
import { tanggalAngka } from './periode.ts';

export type Lembar = {
	judul: string;
	/** Baris judul tambahan di bawah `judul`. */
	subjudul?: string[];
	/** Nama berkas bila berbeda dari judul. */
	berkas?: string;
	kolom: string[];
	/** Judul gabungan per kolom; '' bila kolomnya berdiri sendiri. */
	grup?: string[];
	/** Baris nomor kolom (1), (2), ... seperti pada lampiran. */
	nomor?: boolean;
	/** Angka menjadi sel angka di Excel dan rata kanan di PDF. */
	baris: (string | number)[][];
	kepala?: Record<string, string>;
	/** Data URL; hanya dipakai PDF. */
	logo?: string | null;
	/** Paragraf sebelum tabel. */
	narasi?: string[];
	total?: (string | number)[];
	/** Kedalaman tiap baris pada laporan berjenjang: kolom kedua menjorok, induk ditebalkan. */
	tingkatBaris?: number[];
	/** Per kolom: true untuk uang, yang selalu ditulis dua desimal. */
	uang?: boolean[];
	ttd?: Tanda[];
	/** Excel tanpa judul dan hiasan: baris pertama judul kolom, supaya bisa diimpor lagi. */
	polos?: boolean;
	/** Halaman atau lembar tambahan sesudah tanda tangan. */
	lampiran?: Lembar[];
};

export type Tanda = {
	jabatan: string;
	nama: string;
	nip: string;
	pengantar?: string;
	posisi?: 'kiri' | 'tengah' | 'kanan';
};

export const namaBerkas = (judul: string, akhiran: 'xlsx' | 'pdf') =>
	`${judul
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '')}.${akhiran}`;

const angka = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });
const uang = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function teksPdf(isi: string | number, rupiah: boolean): string {
	const teks = typeof isi === 'number' ? (rupiah ? uang : angka).format(isi) : tanggalAngka(isi);
	// Font bawaan PDF tidak punya tanda ≈ maupun spasi tak terputus.
	return teks.replaceAll('≈', '~').replaceAll(' ', ' ');
}

export const formatExcel = (isi: number, rupiah: boolean) =>
	rupiah || !Number.isInteger(isi) ? '#,##0.00' : '#,##0';

/** Tanggal menjadi sel tanggal sungguhan, supaya bisa diurutkan dan disaring di Excel. */
export function selExcel(isi: string | number, rupiah: boolean) {
	if (typeof isi === 'number') return { value: isi, format: formatExcel(isi, rupiah) };
	if (tanggalAngka(isi) === isi) return { value: isi };
	return { type: Date, value: new Date(`${isi}T00:00:00Z`), format: 'dd/mm/yyyy' };
}

/** Kolom berurutan bergrup sama menjadi satu sel judul selebar jumlahnya. */
export function gabungGrup(grup: string[]) {
	const hasil: { grup: string; mulai: number; lebar: number }[] = [];
	grup.forEach((g, i) => {
		const akhir = hasil.at(-1);
		if (g && akhir?.grup === g) akhir.lebar++;
		else hasil.push({ grup: g, mulai: i, lebar: 1 });
	});
	return hasil;
}

/** Baris judul tabel: satu atau dua tingkat, lalu nomor kolom bila diminta. */
export function kepalaTabel(l: Lembar): CellInput[][] {
	const grup = l.grup ?? [];
	const bertingkat = grup.some(Boolean);
	const atas = bertingkat
		? gabungGrup(l.kolom.map((_, i) => grup[i] ?? '')).map((g) =>
				g.grup
					? { content: g.grup, colSpan: g.lebar }
					: { content: l.kolom[g.mulai], rowSpan: 2 }
			)
		: l.kolom;
	return [
		atas,
		...(bertingkat ? [l.kolom.filter((_, i) => grup[i])] : []),
		...(l.nomor ? [l.kolom.map((_, i) => `(${i + 1})`)] : [])
	];
}

export async function keExcel(l: Lembar): Promise<void> {
	const { default: tulis } = await import('write-excel-file/browser');
	const tebal = (value: string | number | undefined) => ({
		value,
		fontWeight: 'bold' as const
	});
	const satu = (l: Lembar) => {
		const sel = (isi: string | number, i: number) => selExcel(isi, !!l.uang?.[i]);
		const judulKolom = kepalaTabel(l);
		return [
			[tebal(l.judul)],
			...(l.subjudul ?? []).map((s) => [tebal(s)]),
			...Object.entries(l.kepala ?? {}).map(([k, v]) => [{ value: k }, { value: v }]),
			[],
			...(l.narasi ?? []).map((n) => [{ value: n }]),
			// Excel tidak digabung selnya: judul grup ditulis di depan judul kolomnya.
			...(judulKolom.length
				? [l.kolom.map((k, i) => tebal(l.grup?.[i] ? `${l.grup[i]}: ${k}` : k))]
				: []),
			...(l.nomor ? [l.kolom.map((_, i) => ({ value: `(${i + 1})` }))] : []),
			...l.baris.map((b, n) => {
				const tingkat = l.tingkatBaris?.[n];
				if (tingkat === undefined) return b.map(sel);
				const induk = (l.tingkatBaris![n + 1] ?? 0) > tingkat;
				return b.map((isi, i) => ({
					...sel(isi, i),
					...(i === 1 && { indent: tingkat }),
					...(induk && { fontWeight: 'bold' as const })
				}));
			}),
			...(l.total?.length
				? [l.total.map((t, i) => ({ ...sel(t, i), fontWeight: 'bold' as const }))]
				: []),
			...(l.ttd ?? []).flatMap((p) => [
				[],
				...(p.pengantar ? [[{ value: p.pengantar }]] : []),
				[{ value: p.jabatan }],
				[{ value: p.nama }],
				[{ value: `NIP. ${p.nip}` }]
			])
		];
	};
	const data = l.polos
		? [l.kolom.map(tebal), ...l.baris.map((b) => b.map((value) => ({ value })))]
		: [l, ...(l.lampiran ?? [])].flatMap((bagian, n) => [
				...(n ? [[], []] : []),
				...satu(bagian)
			]);
	const columns = l.kolom.map((judul, i) => ({
		width: Math.min(
			48,
			Math.max(judul.length, ...l.baris.map((b) => String(b[i]).length), 8) + 2
		)
	}));
	await tulis(data, { columns }).toFile(namaBerkas(l.berkas ?? l.judul, 'xlsx'));
}

export async function kePdf(l: Lembar): Promise<void> {
	const [{ jsPDF }, { autoTable }] = await Promise.all([
		import('jspdf'),
		import('jspdf-autotable')
	]);
	const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
	const lebar = doc.internal.pageSize.getWidth();
	const tinggi = doc.internal.pageSize.getHeight();
	const tengah = { align: 'center' as const };
	const bawahTabel = () =>
		(doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;

	if (l.logo) doc.addImage(l.logo, 14, 8, 18, 18, undefined, 'FAST');

	function tabel(l: Lembar, atas: number) {
		let y = atas;
		doc.setFontSize(12).setFont('helvetica', 'bold');
		for (const baris of [l.judul, ...(l.subjudul ?? [])]) {
			if (!baris) continue;
			doc.text(teksPdf(baris, false), lebar / 2, y, tengah);
			y += 5.5;
		}
		doc.setFontSize(9).setFont('helvetica', 'normal');
		y += 2;
		for (const [label, isi] of Object.entries(l.kepala ?? {})) {
			doc.text(`${label}: ${teksPdf(isi, false)}`, 14, y);
			y += 4.5;
		}
		for (const paragraf of l.narasi ?? []) {
			const potongan: string[] = doc.splitTextToSize(teksPdf(paragraf, false), lebar - 28);
			doc.text(potongan, 14, y + 1);
			y += potongan.length * 4.5;
		}
		autoTable(doc, {
			startY: y + 1,
			head: kepalaTabel(l),
			body: l.baris.map((b) => b.map((isi, i) => teksPdf(isi, !!l.uang?.[i]))),
			foot: l.total?.length ? [l.total.map((isi, i) => teksPdf(isi, !!l.uang?.[i]))] : undefined,
			showFoot: 'lastPage',
			theme: 'grid',
			// Format resmi punya sampai 16 kolom.
			styles: { fontSize: l.kolom.length > 11 ? 7 : 8, cellPadding: 1.2 },
			headStyles: {
				fillColor: [4, 120, 87],
				halign: 'center',
				valign: 'middle',
				lineWidth: 0.1,
				lineColor: 200
			},
			footStyles: { fillColor: [241, 244, 245], textColor: 20 },
			didParseCell: (d) => {
				const angka = typeof l.baris[0]?.[d.column.index] === 'number';
				if (angka && d.section !== 'head') d.cell.styles.halign = 'right';
				const tingkat = d.section === 'body' ? l.tingkatBaris?.[d.row.index] : undefined;
				if (tingkat === undefined) return;
				if ((l.tingkatBaris![d.row.index + 1] ?? 0) > tingkat) d.cell.styles.fontStyle = 'bold';
				if (d.column.index === 1) {
					d.cell.styles.cellPadding = { top: 1.2, right: 1.2, bottom: 1.2, left: 1.2 + tingkat * 4 };
				}
			}
		});
	}

	tabel(l, 14);

	if (l.ttd?.length) {
		const X = { kiri: 0.2, tengah: 0.5, kanan: 0.8 };
		// Tanda tangan "Mengetahui" di tengah berada di bawah pihak kiri dan kanan.
		const bertiga = l.ttd.length > 2;
		const perlu = bertiga ? 80 : 42;
		let atas = bawahTabel() + 10;
		if (atas + perlu > tinggi) {
			doc.addPage();
			atas = 20;
		}
		doc.setFontSize(9).setFont('helvetica', 'normal');
		l.ttd.forEach((p, i) => {
			const x = lebar * (p.posisi ? X[p.posisi] : (i + 0.5) / l.ttd!.length);
			const y = atas + (bertiga && p.posisi === 'tengah' ? 40 : 0);
			if (p.pengantar) doc.text(teksPdf(p.pengantar, false), x, y, tengah);
			doc.text(teksPdf(p.jabatan, false), x, y + 5, tengah);
			doc.text(teksPdf(p.nama, false), x, y + 29, tengah);
			doc.text(`NIP. ${p.nip}`, x, y + 34, tengah);
		});
	}

	for (const lampiran of l.lampiran ?? []) {
		doc.addPage();
		tabel(lampiran, 14);
	}
	doc.save(namaBerkas(l.berkas ?? l.judul, 'pdf'));
}
