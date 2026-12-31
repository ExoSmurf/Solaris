import { devices, test, expect } from '@playwright/test';
import { waitForIdle } from './helpers.ts';

test('a link to a render opens it over its planet, and the address follows the shown render', async ({ page }) => {
    test.setTimeout(240_000);
    await page.goto('/earth/tropical-archipelago?test');
    await page.waitForFunction(() => window.__solar?.loaded);
    await page.locator('#entryStart').click();
    const viewer = page.locator('#planetViewer');
    await expect(viewer).toContainText('7 / 8', { timeout: 120_000 });
    await expect(page).toHaveURL(/\/earth\/tropical-archipelago\?test$/);
    const entries = await page.evaluate(() => history.length);

    await viewer.getByRole('button', { name: 'Next render' }).click();
    await expect(page).toHaveURL(/\/earth\/mountain-island-blue-grove\?test$/);
    expect(await page.evaluate(() => history.length)).toBe(entries);

    const closings = [
        () => page.keyboard.press('Escape'),
        () => viewer.getByRole('button', { name: 'Close' }).click(),
        () => page.goBack(),
    ];
    for (const close of closings) {
        await close();
        await expect(viewer).toBeHidden();
        await expect(page).toHaveURL(/\/earth\?test$/);
        await page.goForward();
        await expect(viewer).toContainText('8 / 8');
        await expect(page).toHaveURL(/\/earth\/mountain-island-blue-grove\?test$/);
    }
    await page.goBack();
    await expect(viewer).toBeHidden();
    await waitForIdle(page);
    expect(await page.evaluate(() => window.__solar.cameraMode)).toBe('focused');
});

test('a phone opens the same render from the same link', async ({ browser }) => {
    const { userAgent, viewport } = devices['iPhone 13'];
    const context = await browser.newContext({ userAgent, viewport, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    await page.goto('/pyrox/lava-lake-crater');
    const viewer = page.locator('#phoneViewer');
    await expect(viewer).toContainText('2 / 2');
    await expect(page).toHaveURL(/\/pyrox\/lava-lake-crater$/);
    await page.goBack();
    await expect(viewer).toBeHidden();
    await expect(page).toHaveURL(/\/mobile\.html#pyrox$/);
    await expect(page.getByRole('heading', { name: 'Pyrox' })).toBeInViewport();
    await context.close();
});
