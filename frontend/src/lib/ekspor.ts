/** Membuat berkas Excel dan PDF di browser. Pustakanya baru diunduh saat dipakai. */
export type Lembar = {
	judul: string;
	/** Nama berkas bila berbeda dari judul. */
	berkas?: string;
	kolom: string[];
	/** Angka menjadi sel angka di Excel dan rata kanan di PDF. */
	baris: (string | number)[][];
	kepala?: Record<string, string>;
	total?: (string | number)[];
	/** Per kolom: true untuk uang, yang selalu ditulis dua desimal. */
	uang?: boolean[];
	ttd?: { jabatan: string; nama: string; nip: string }[];
};

export const namaBerkas = (judul: string, akhiran: 'xlsx' | 'pdf') =>
	`${judul
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '')}.${akhiran}`;

const angka = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });
const uang = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function teksPdf(isi: string | number, rupiah: boolean): string {
	const teks = typeof isi === 'number' ? (rupiah ? uang : angka).format(isi) : isi;
	// Font bawaan PDF tidak punya tanda ≈ maupun spasi tak terputus.
	return teks.replaceAll('≈', '~').replaceAll('\u00a0', ' ');
}

export const formatExcel = (isi: number, rupiah: boolean) =>
	rupiah || !Number.isInteger(isi) ? '#,##0.00' : '#,##0';

export async function keExcel(l: Lembar): Promise<void> {
	const { default: tulis } = await import('write-excel-file/browser');
	const tebal = (value: string | number | undefined) => ({
		value,
		fontWeight: 'bold' as const
	});
	const sel = (isi: string | number, i: number) =>
		typeof isi === 'number'
			? { value: isi, format: formatExcel(isi, !!l.uang?.[i]) }
			: { value: isi };
	const data = [
		[tebal(l.judul)],
		...Object.entries(l.kepala ?? {}).map(([k, v]) => [{ value: k }, { value: v }]),
		[],
		l.kolom.map(tebal),
		...l.baris.map((b) => b.map(sel)),
		...(l.total?.length ? [l.total.map((t, i) => ({ ...sel(t, i), fontWeight: 'bold' as const }))] : []),
		...(l.ttd ?? []).flatMap((p) => [
			[],
			[{ value: p.jabatan }],
			[{ value: p.nama }],
			[{ value: `NIP ${p.nip}` }]
		])
	];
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
	let y = 14;
	doc.setFontSize(13).setFont('helvetica', 'bold');
	doc.text(teksPdf(l.judul, false), lebar / 2, y, { align: 'center' });
	doc.setFontSize(9).setFont('helvetica', 'normal');
	y += 7;
	for (const [label, isi] of Object.entries(l.kepala ?? {})) {
		doc.text(`${label}: ${teksPdf(isi, false)}`, 14, y);
		y += 4.5;
	}
	autoTable(doc, {
		startY: y,
		head: [l.kolom],
		body: l.baris.map((b) => b.map((isi, i) => teksPdf(isi, !!l.uang?.[i]))),
		foot: l.total?.length ? [l.total.map((isi, i) => teksPdf(isi, !!l.uang?.[i]))] : undefined,
		showFoot: 'lastPage',
		theme: 'grid',
		styles: { fontSize: 8, cellPadding: 1.5 },
		headStyles: { fillColor: [4, 120, 87] },
		footStyles: { fillColor: [241, 244, 245], textColor: 20 },
		didParseCell: (d) => {
			const angka = typeof l.baris[0]?.[d.column.index] === 'number';
			if (angka && d.section !== 'head') d.cell.styles.halign = 'right';
		}
	});
	if (l.ttd?.length) {
		let atas = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;
		if (atas + 35 > doc.internal.pageSize.getHeight()) {
			doc.addPage();
			atas = 20;
		}
		l.ttd.forEach((p, i) => {
			const x = (lebar / l.ttd!.length) * (i + 0.5);
			const tengah = { align: 'center' as const };
			doc.text(teksPdf(p.jabatan, false), x, atas, tengah);
			doc.text(teksPdf(p.nama, false), x, atas + 24, tengah);
			doc.text(`NIP ${p.nip}`, x, atas + 29, tengah);
		});
	}
	doc.save(namaBerkas(l.berkas ?? l.judul, 'pdf'));
}
