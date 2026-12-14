<!-- Hanya dimuat saat PUBLIC_MOCK=1: berisi password akun contoh. -->
<script lang="ts">
	import { judulPeran } from '#lib/peran.ts';
	import { db, PASSWORD_CONTOH } from './db.ts';

	let { onpilih }: { onpilih: (email: string, password: string) => void } = $props();

	// Akun bawaan yang password-nya belum diganti.
	const akun = db.data.pengguna.filter(
		(p) =>
			p.status === 'AKTIF' && p.email.endsWith('@contoh.test') && p.password === PASSWORD_CONTOH
	);
</script>

{#if akun.length}
	<section aria-labelledby="judul-demo">
		<h2 id="judul-demo">Akun demo</h2>
		<p>Data tiruan untuk percobaan. Password semua akun: <code>{PASSWORD_CONTOH}</code></p>
		<ul>
			{#each akun as a (a.id)}
				<li>
					<button type="button" onclick={() => onpilih(a.email, a.password)}>
						<strong>{a.peran.map((p) => judulPeran(p.kode)).join(', ')}</strong>
						<span>{a.email}</span>
						<small>{a.unitNama}</small>
					</button>
				</li>
			{/each}
		</ul>
	</section>
{/if}

<style>
	section {
		margin-top: 1.5rem;
		padding-top: 1.25rem;
		border-top: 1px solid var(--garis);
	}

	h2 {
		margin: 0;
		font-size: 1rem;
	}

	p {
		margin: 0.25rem 0 0.75rem;
		font-size: 0.875rem;
		color: var(--teks-redup);
	}

	code {
		color: var(--teks);
		overflow-wrap: anywhere;
	}

	ul {
		display: grid;
		gap: 0.5rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	button {
		flex-direction: column;
		align-items: flex-start;
		gap: 0;
		width: 100%;
		padding-block: 0.5rem;
		line-height: 1.4;
		text-align: left;
		overflow-wrap: anywhere;
	}

	span,
	small {
		color: var(--teks-redup);
	}
</style>
