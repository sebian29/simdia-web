<script module lang="ts">
	/** `anak` untuk pohon yang sudah lengkap; `punyaAnak` untuk yang dimuat per simpul. */
	export type ButirPohon<T> = { id: string; anak?: T[]; punyaAnak?: boolean };
</script>

<script lang="ts" generics="T extends ButirPohon<T>">
	import { tick } from 'svelte';
	import { GalatApi } from '#lib/api/client.ts';

	type Props = {
		/** Nama pohon untuk pembaca layar. */
		judul: string;
		/** Simpul akar. */
		simpul: T[];
		label: (simpul: T) => string;
		onpilih: (simpul: T) => void;
		/** Id simpul yang sedang dipilih. */
		terpilih?: string;
		/** Bila ada, anak dimuat saat simpul dibuka dan pohon mulai tertutup. */
		muatAnak?: (simpul: T) => Promise<T[]>;
		/** Id elemen yang menerangkan pohon, misalnya pesan galat. */
		keterangan?: string;
	};

	let { judul, simpul, label, onpilih, terpilih, muatAnak, keterangan }: Props = $props();

	let daftar: HTMLUListElement;
	let dibuka = $state<Record<string, boolean>>({});
	let dimuat = $state.raw<Record<string, { induk: T; anak: T[] }>>({});
	let memuat = $state('');
	let galat = $state('');
	let fokusId = $state('');

	type Baris = { s: T; level: number; posisi: number; jumlah: number; induk: string | null };

	const anakDari = (s: T) => dimuat[s.id]?.anak ?? s.anak;
	const punya = (s: T) => {
		const anak = anakDari(s);
		return anak ? anak.length > 0 : !!s.punyaAnak;
	};
	const terbuka = (s: T) => punya(s) && (dibuka[s.id] ?? !muatAnak);

	let terlihat = $derived.by(() => {
		const hasil: Baris[] = [];
		const susun = (anak: T[], level: number, induk: string | null) => {
			anak.forEach((s, i) => {
				hasil.push({ s, level, posisi: i + 1, jumlah: anak.length, induk });
				if (terbuka(s)) susun(anakDari(s) ?? [], level + 1, s.id);
			});
		};
		susun(simpul, 1, null);
		return hasil;
	});

	// Tepat satu butir masuk urutan Tab.
	let aktif = $derived(
		(
			terlihat.find((b) => b.s.id === fokusId) ??
			terlihat.find((b) => b.s.id === terpilih) ??
			terlihat[0]
		)?.s.id
	);

	async function muatSimpul(induk: T) {
		galat = '';
		memuat = induk.id;
		try {
			const anak = await muatAnak!(induk);
			dimuat = { ...dimuat, [induk.id]: { induk, anak } };
			return true;
		} catch (sebab) {
			if (!(sebab instanceof GalatApi)) throw sebab;
			galat = `Cabang ${label(induk)} gagal dimuat: ${sebab.message}`;
			return false;
		} finally {
			memuat = '';
		}
	}

	export async function buka(s: T) {
		if (muatAnak && !dimuat[s.id] && !(await muatSimpul(s))) return;
		dibuka[s.id] = true;
	}

	/** Memuat ulang cabang yang sudah pernah dibuka, setelah data berubah. */
	export async function muatUlang() {
		for (const { induk } of Object.values(dimuat)) await muatSimpul(induk);
	}

	async function fokus(id: string) {
		fokusId = id;
		await tick();
		daftar.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`)?.focus();
	}

	const ganti = (s: T) => (terbuka(s) ? (dibuka[s.id] = false) : buka(s));

	function tombol(event: KeyboardEvent, i: number) {
		if (event.altKey || event.ctrlKey || event.metaKey) return;
		const { s, induk } = terlihat[i];
		const ke = (tujuan: number) => {
			if (terlihat[tujuan]) fokus(terlihat[tujuan].s.id);
		};
		const aksi: Record<string, () => void> = {
			ArrowDown: () => ke(i + 1),
			ArrowUp: () => ke(i - 1),
			Home: () => ke(0),
			End: () => ke(terlihat.length - 1),
			ArrowRight: () => {
				if (terbuka(s)) ke(i + 1);
				else if (punya(s)) buka(s);
			},
			ArrowLeft: () => {
				if (terbuka(s)) dibuka[s.id] = false;
				else if (induk) fokus(induk);
			},
			Enter: () => onpilih(s),
			' ': () => onpilih(s)
		};
		if (!aksi[event.key]) return;
		event.preventDefault();
		aksi[event.key]();
	}
</script>

<p role="status">{memuat ? 'Memuat cabang...' : ''}</p>
<p role="alert">{galat}</p>

<ul bind:this={daftar} role="tree" aria-label={judul} aria-describedby={keterangan}>
	{#each terlihat as { s, level, posisi, jumlah }, i (s.id)}
		<li
			role="treeitem"
			data-id={s.id}
			tabindex={s.id === aktif ? 0 : -1}
			aria-level={level}
			aria-posinset={posisi}
			aria-setsize={jumlah}
			aria-selected={s.id === terpilih}
			aria-expanded={punya(s) ? terbuka(s) : undefined}
			aria-busy={memuat === s.id || undefined}
			style:--level={level - 1}
			onfocus={() => (fokusId = s.id)}
			onkeydown={(event) => tombol(event, i)}
			onclick={() => {
				fokus(s.id);
				onpilih(s);
			}}
		>
			<!-- Untuk tetikus dan sentuh; papan ketik memakai panah pada butirnya. -->
			<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
			<span
				class="panah"
				aria-hidden="true"
				onclick={(event) => {
					if (!punya(s)) return;
					event.stopPropagation();
					fokus(s.id);
					ganti(s);
				}}
			>
				{punya(s) ? (terbuka(s) ? '▾' : '▸') : ''}
			</span>
			<span class="teks">{label(s)}</span>
		</li>
	{/each}
</ul>

<style>
	ul {
		margin: 0;
		padding: 0.25rem;
		list-style: none;
		border: 1px solid #c4c4c4;
		border-radius: 4px;
	}

	li {
		display: flex;
		align-items: center;
		min-height: 2.75rem;
		/* Indentasi dibatasi supaya tingkat 7 tetap terbaca di layar sempit. */
		padding-left: calc(var(--level) * min(1.25rem, 2.5vw));
		border-left: 4px solid transparent;
		cursor: pointer;
	}

	li:hover {
		background: #e6ecf7;
	}

	li[aria-selected='true'] {
		font-weight: 700;
		background: #e6ecf7;
		border-left-color: #0b3d91;
	}

	li:focus-visible {
		outline-offset: -3px;
	}

	.panah {
		display: flex;
		flex: 0 0 2.75rem;
		align-self: stretch;
		align-items: center;
		justify-content: center;
	}

	.teks {
		min-width: 0;
		overflow-wrap: anywhere;
	}

	[role='alert'] {
		color: #a4000f;
		font-weight: 600;
	}
</style>
