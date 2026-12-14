/**
 * Jalur aplikasi (`/transaksi`) dan alamat di peramban berbeda bila situs dipasang di bawah
 * sub-jalur, misalnya GitHub Pages (`/nama-repo/transaksi`).
 */
import { resolve } from '$app/paths';

const awalan = resolve('/(app)').replace(/\/$/, '');

/** Jalur aplikasi menjadi alamat untuk `href`, `goto`, dan `location`. */
export const ke = (jalur: string): string => awalan + jalur;

/** Kebalikan `ke`: `page.url.pathname` menjadi jalur aplikasi. */
export const jalurAplikasi = (pathname: string): string => pathname.slice(awalan.length) || '/';
