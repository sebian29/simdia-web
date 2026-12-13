import { auth } from './auth.ts';

/** `auth` harus pertama: ia memuat penolakan WAJIB_GANTI_PASSWORD untuk semua endpoint. */
export const handlers = [...auth];
