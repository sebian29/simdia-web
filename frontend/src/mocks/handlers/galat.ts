import { HttpResponse } from 'msw';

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
