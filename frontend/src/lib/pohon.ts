type Datar = { id: string; parentId: string | null };

/** Id `id` beserta semua simpul di bawahnya. */
export function turunan(datar: Datar[], id: string): Set<string> {
	const hasil = new Set([id]);
	// Set yang bertambah saat diiterasi tetap dikunjungi sampai habis.
	for (const induk of hasil) {
		for (const d of datar) if (d.parentId === induk) hasil.add(d.id);
	}
	return hasil;
}

/**
 * Urutan pohon: induk sebelum anaknya, saudara menurut kode. Simpul yang induknya tidak ada di
 * `datar` diperlakukan sebagai akar.
 */
export function urutPohon<T extends Datar & { kodeLokasi: string }>(datar: T[]): T[] {
	const ada = new Set(datar.map((d) => d.id));
	const anak = new Map<string | null, T[]>();
	const urut = [...datar].sort((a, b) =>
		a.kodeLokasi.localeCompare(b.kodeLokasi, 'id', { numeric: true })
	);
	for (const d of urut) {
		const induk = d.parentId !== null && ada.has(d.parentId) ? d.parentId : null;
		if (!anak.has(induk)) anak.set(induk, []);
		anak.get(induk)!.push(d);
	}
	const hasil: T[] = [];
	const susur = (induk: string | null) => {
		for (const d of anak.get(induk) ?? []) {
			hasil.push(d);
			susur(d.id);
		}
	};
	susur(null);
	return hasil;
}

/** Simpul aktif yang semua induknya di dalam `datar` juga aktif; urutan `datar` dipertahankan. */
export function cabangAktif<T extends Datar & { aktif: boolean }>(datar: T[]): T[] {
	const simpul = new Map(datar.map((d) => [d.id, d]));
	const aktif = (d: T): boolean => {
		const induk = d.parentId === null ? undefined : simpul.get(d.parentId);
		return d.aktif && (!induk || aktif(induk));
	};
	return datar.filter(aktif);
}
