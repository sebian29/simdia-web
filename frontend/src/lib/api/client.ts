import createClient from 'openapi-fetch';
import type { components, paths } from './schema.d.ts';

export const api = createClient<paths>({
	// Node menolak URL relatif, jadi Vitest memakai localhost.
	baseUrl: globalThis.location?.origin ?? 'http://localhost',
	credentials: 'include',
	// fetch dibaca saat dipanggil: MSW menggantinya setelah modul ini dimuat.
	fetch: (request) => globalThis.fetch(request)
});

api.use({
	onRequest({ request }) {
		const token = globalThis.document?.cookie
			.split('; ')
			.find((c) => c.startsWith('XSRF-TOKEN='))
			?.slice('XSRF-TOKEN='.length);
		if (token) request.headers.set('X-XSRF-TOKEN', decodeURIComponent(token));
		return request;
	}
});

export class GalatApi extends Error {
	override name = 'GalatApi';

	constructor(
		/** Status HTTP; 0 bila tidak ada balasan yang bisa dipakai. */
		readonly status: number,
		readonly kode: string,
		pesan: string,
		readonly errors: Record<string, string> = {},
		opsi?: ErrorOptions
	) {
		super(pesan, opsi);
	}
}

export async function ambil<T>(
	permintaan: Promise<{ data?: T; error?: unknown; response: Response }>
): Promise<T> {
	const { data, error, response } = await permintaan.catch((sebab: unknown) => {
		// fetch menolak dengan TypeError; selain itu berasal dari membaca balasan (misalnya HTML berstatus 200).
		const [kode, pesan] =
			sebab instanceof TypeError
				? ['TIDAK_TERHUBUNG', 'Tidak dapat menghubungi server']
				: ['BALASAN_TIDAK_SAH', 'Balasan server tidak dapat dibaca'];
		throw new GalatApi(0, kode, pesan, {}, { cause: sebab });
	});

	if (response.ok) return data as T;

	// Proxy bisa membalas HTML atau badan kosong, bukan problem+json.
	const problem = (typeof error === 'object' && error !== null ? error : {}) as Partial<
		components['schemas']['Problem']
	>;
	throw new GalatApi(
		response.status,
		problem.kode ?? 'GALAT_SERVER',
		problem.detail ?? problem.title ?? `Permintaan gagal (${response.status})`,
		problem.errors
	);
}
