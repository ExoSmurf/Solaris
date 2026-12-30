import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { flyTo, openApp, waitForIdle } from './helpers.ts';

const commission = (page: Page) => page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Commission' });
const isAway = (page: Page) => page.evaluate(() => document.body.hasAttribute('data-away'));
const pose = (page: Page) => page.evaluate(() => {
    const { camera } = window.__solar;
    return { fov: camera.fov, view: camera.view?.enabled ?? false, layers: camera.layers.mask };
});

test.beforeEach(async ({ page }) => {
    await openApp(page);
});

test('Commission flies to the city, shows the steps and comes back', async ({ page }) => {
    await commission(page).click();
    const label = page.locator('#cityLabel');
    await expect.poll(() => label.evaluate((node) => node.style.getPropertyValue('--shown')), { timeout: 60_000 }).toBe('1.000');
    await expect(label).toContainText('Sketch');
    const dialog = page.locator('#commissionDialog');
    await dialog.getByRole('button', { name: 'Copy and continue' }).click();
    await expect(label).toContainText('Shape');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect(label).toContainText('Finished terrain');
    await dialog.getByRole('button', { name: 'Done' }).click();
    await expect(dialog).toBeHidden();
    await waitForIdle(page);
    expect(await isAway(page)).toBe(false);
    await flyTo(page, 'Venus');
    expect(await page.evaluate(() => window.__solar.planet)).toBeGreaterThan(0);
});

test('Escape turns back in the middle of the flight, exactly to the close planet', async ({ page }) => {
    await flyTo(page, 'Venus');
    await page.getByRole('button', { name: 'View renders' }).click();
    await page.waitForFunction(() => window.__solar.cameraMode === 'focused');
    const before = await pose(page);
    await commission(page).click();
    await page.waitForTimeout(1200);
    expect(await isAway(page)).toBe(true);
    await page.keyboard.press('Escape');
    await waitForIdle(page);
    expect(await page.evaluate(() => window.__solar.cameraMode)).toBe('focused');
    const after = await pose(page);
    expect(after.fov).toBeCloseTo(before.fov, 0);
    expect({ view: after.view, layers: after.layers }).toEqual({ view: before.view, layers: before.layers });
    await expect(page.getByRole('region', { name: 'Venus' })).toBeVisible();
});

test('the flight waits until the camera of the system stops', async ({ page }) => {
    await page.getByRole('navigation', { name: 'Worlds' }).getByRole('button', { name: /^Earth,/ }).click();
    await commission(page).click();
    expect(await page.evaluate(() => window.__solar.cameraMode)).toBe('travel');
    expect(await isAway(page)).toBe(false);
    await expect.poll(() => isAway(page), { timeout: 60_000 }).toBe(true);
    expect(await page.evaluate(() => window.__solar.cameraMode)).toBe('follow');
});
