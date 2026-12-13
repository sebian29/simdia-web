import { HttpResponse, type JsonBodyType } from 'msw';

export function galat(
	status: number,
	kode: string,
	detail: string,
	errors?: Record<string, string>
) {
	return HttpResponse.json(
		{ status, kode, detail, errors },
		{ status, headers: { 'Content-Type': 'application/problem+json' } }
	);
}

/** Balasan 400 bila ada pemeriksaan yang gagal. */
export function tidakSah(periksa: Record<string, string | null>) {
	const errors = Object.fromEntries(
		Object.entries(periksa).filter((p): p is [string, string] => p[1] !== null)
	);
	if (Object.keys(errors).length) return galat(400, 'VALIDASI', 'Periksa kembali isian', errors);
}

export const badan = async <T extends JsonBodyType>(request: Request) =>
	(await request.json()) as T;
