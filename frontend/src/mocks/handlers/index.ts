import { pekerjaan } from './pekerjaan.ts';
import { audit } from './audit.ts';
import { auth } from './auth.ts';
import { barang } from './barang.ts';
import { identitas } from './identitas.ts';
import { laporan } from './laporan.ts';
import { opname } from './opname.ts';
import { pengguna } from './pengguna.ts';
import { periode } from './periode.ts';
import { satuan } from './satuan.ts';
import { stok } from './stok.ts';
import { transaksi } from './transaksi.ts';
import { tutupBuku } from './tutupBuku.ts';
import { unit } from './unit.ts';

/** `auth` harus pertama: ia memuat penolakan WAJIB_GANTI_PASSWORD untuk semua endpoint. */
export const handlers = [
	...auth,
	...pengguna,
	...unit,
	...barang,
	...satuan,
	...transaksi,
	...stok,
	...opname,
	...periode,
	...laporan,
	...audit,
	...identitas,
	...tutupBuku,
	...pekerjaan
];
