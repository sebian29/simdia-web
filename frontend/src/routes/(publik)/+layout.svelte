<script lang="ts">
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<main>
	<p class="nama">SIMDIA</p>
	{@render children()}
</main>

<style>
	main {
		max-width: 26rem;
		margin: 0 auto;
		padding: 2rem 1rem;
	}

	.nama {
		margin: 0;
		font-weight: 700;
	}

	main :global(h1) {
		margin-top: 0.5rem;
	}

	main :global(button) {
		width: 100%;
		min-height: 2.75rem;
		padding: 0 1rem;
		font: inherit;
		font-weight: 600;
		color: #ffffff;
		background: #0b3d91;
		border: 1px solid #0b3d91;
		border-radius: 4px;
		cursor: pointer;
	}

	main :global(button:disabled) {
		color: #1a1a1a;
		background: #d9d9d9;
		border-color: #595959;
		cursor: progress;
	}

	main :global(button.sekunder) {
		color: #0b3d91;
		background: #ffffff;
	}

	main :global([role='alert']) {
		color: #a4000f;
		font-weight: 600;
	}

	/* Wilayah live tetap ada di halaman agar isinya diumumkan saat berubah. */
	main :global([role='alert']:empty),
	main :global([role='status']:empty) {
		margin: 0;
	}
</style>
