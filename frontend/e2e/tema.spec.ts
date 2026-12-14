import { expect, test } from '@playwright/test';

const tema = () => document.documentElement.dataset.tema;

test('tema mengikuti sistem, bisa diganti, dan diingat', async ({ page }) => {
	await page.emulateMedia({ colorScheme: 'dark' });
	await page.goto('/masuk');
	await expect.poll(() => page.evaluate(tema)).toBe('gelap');

	await page.getByRole('button', { name: 'Ganti ke tema terang' }).click();
	await expect.poll(() => page.evaluate(tema)).toBe('terang');

	await page.reload();
	await expect.poll(() => page.evaluate(tema)).toBe('terang');
	await expect(page.getByRole('button', { name: 'Ganti ke tema gelap' })).toBeVisible();
});
