type Datar = { id: string; parentId: string | null };

export type Simpul<T> = T & { anak: Simpul<T>[] };

/** Simpul yang induknya tidak ada di `datar` menjadi akar; urutan `datar` dipertahankan. */
export function susunPohon<T extends Datar>(datar: T[]): Simpul<T>[] {
	const simpul = new Map(datar.map((d) => [d.id, { ...d, anak: [] } as Simpul<T>]));
	const akar: Simpul<T>[] = [];
	for (const s of simpul.values()) {
		const induk = s.parentId === null ? undefined : simpul.get(s.parentId);
		(induk?.anak ?? akar).push(s);
	}
	return akar;
}

/** Id `id` beserta semua simpul di bawahnya. */
export function turunan(datar: Datar[], id: string): Set<string> {
	const hasil = new Set([id]);
	// Set yang bertambah saat diiterasi tetap dikunjungi sampai habis.
	for (const induk of hasil) {
		for (const d of datar) if (d.parentId === induk) hasil.add(d.id);
	}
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
