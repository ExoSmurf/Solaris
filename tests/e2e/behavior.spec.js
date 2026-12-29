import { test, expect } from '@playwright/test';
import { openApp, waitForIdle, waitForWarpDone, worldNames, worldButton, otherSystemButton, levelButton, flyTo, goToLevel } from './helpers.js';

const SUN_BAR = ['Sun', 'Venus', 'Earth', 'Saturn', 'Pluto'];
const BLACKHOLE_BAR = ['Black hole', 'Pyrox', 'Mirethul', 'Aerolith', 'Skarnis', 'Neptune'];

test.beforeEach(async ({ page }) => {
    await openApp(page);
});

test('app loads into the sun system with the expected planet bar', async ({ page }) => {
    expect(await page.evaluate(() => window.__solar.system)).toBe(1);
    expect(await worldNames(page)).toEqual(SUN_BAR);
});

test('starts at the system level, with renders locked until a planet is chosen', async ({ page }) => {
    await expect(levelButton(page, 'System')).toHaveAttribute('aria-current', 'step');
    await expect(levelButton(page, 'Renders')).toBeDisabled();
});

test('clicking a planet in the bar selects it and fills the info panel', async ({ page }) => {
    await flyTo(page, 'Venus');

    expect(await page.evaluate(() => window.__solar.planet)).toBe(1);
    await expect(page.locator('#name')).toHaveText('Venus');
    await expect(page.locator('#id')).toHaveText('VE-57');
    await expect(page.locator('#informacjeDiam')).toHaveText('8,507 Blocks');
});

test('Earth info panel shows its data', async ({ page }) => {
    await flyTo(page, 'Earth');

    await expect(page.locator('#name')).toHaveText('Earth');
    await expect(page.locator('#id')).toHaveText('ER-23');
    await expect(page.locator('#informacjeOrbitalPeriod')).toContainText('365.25 days');
});

test('the other system button switches to the black hole bar and back', async ({ page }) => {
    await otherSystemButton(page).click();
    await expect.poll(() => page.evaluate(() => window.__solar.system), { timeout: 60_000 }).toBe(2);
    await waitForIdle(page);
    expect(await worldNames(page)).toEqual(BLACKHOLE_BAR);

    await waitForWarpDone(page);
    await waitForIdle(page);
    await otherSystemButton(page).click();
    await expect.poll(() => page.evaluate(() => window.__solar.system), { timeout: 60_000 }).toBe(1);
    await waitForIdle(page);
    expect(await worldNames(page)).toEqual(SUN_BAR);
});

test('planet bar is locked while the camera is moving', async ({ page }) => {
    await worldButton(page, 'Pluto').click();
    await expect(worldButton(page, 'Venus')).toHaveAttribute('aria-disabled', 'true');
    await waitForIdle(page);
    await expect(worldButton(page, 'Venus')).toHaveAttribute('aria-disabled', 'false');
});

test('Renders level zooms the camera in (fov drops below 45)', async ({ page }) => {
    await flyTo(page, 'Venus');
    await levelButton(page, 'Renders').click();
    await expect.poll(() => page.evaluate(() => window.__solar.fov), { timeout: 30_000 }).toBeLessThan(45);
});

test('the right arrow walks the planets in order and skips the moon', async ({ page }) => {
    const visited = [];
    for (let i = 0; i < 3; i++) {
        await page.keyboard.press('ArrowRight');
        await waitForIdle(page);
        visited.push(await page.evaluate(() => window.__solar.planet));
    }
    expect(visited).toEqual([1, 2, 4]);
    expect(await page.evaluate(() => window.__solar.cameraMode)).toBe('follow');
});

test('focus shows the info panel and unfocus hides it again', async ({ page }) => {
    await flyTo(page, 'Earth');
    await expect(page.locator('#inspekcja')).toBeHidden();

    await goToLevel(page, 'Renders');
    expect(await page.evaluate(() => window.__solar.cameraMode)).toBe('focused');
    await expect(page.locator('#inspekcja')).toBeVisible();
    await expect(levelButton(page, 'Renders')).toHaveAttribute('aria-current', 'step');

    await goToLevel(page, 'Planet');
    expect(await page.evaluate(() => window.__solar.cameraMode)).toBe('follow');
    await expect(page.locator('#inspekcja')).toBeHidden();
    expect(await page.evaluate(() => window.__solar.fov)).toBeCloseTo(45);
});

test('camera status: searching -> locking in -> zooming -> fades out, nothing while zooming out', async ({ page }) => {
    await page.evaluate(() => {
        const element = document.getElementById('cameraStatus');
        window.__statusLog = [];
        const record = () => window.__statusLog.push(`${element.dataset.state}|${element.textContent}`);
        new MutationObserver(record).observe(element, { attributes: true, childList: true, characterData: true, subtree: true });
    });

    await flyTo(page, 'Earth');
    await goToLevel(page, 'Renders');
    await expect(page.locator('#cameraStatus')).toHaveAttribute('data-state', 'fading');

    const log = await page.evaluate(() => window.__statusLog);
    const firstIndex = (pattern) => log.findIndex((entry) => pattern.test(entry));
    const searching = firstIndex(/^visible\|searching\.\.\.$/);
    const locking = firstIndex(/^visible\|locking in\.\.\.$/);
    const zooming = firstIndex(/^visible\|zooming\.\.\.$/);
    const fading = firstIndex(/^fading\|zooming\.\.\.$/);
    expect(searching, JSON.stringify(log)).toBeGreaterThanOrEqual(0);
    expect(locking, JSON.stringify(log)).toBeGreaterThan(searching);
    expect(zooming, JSON.stringify(log)).toBeGreaterThan(locking);
    expect(fading, JSON.stringify(log)).toBeGreaterThan(zooming);

    await levelButton(page, 'Planet').click();
    await expect.poll(() => page.evaluate(() => window.__solar.cameraMode)).toBe('focusOut');
    await expect(page.locator('#cameraStatus')).toHaveAttribute('data-state', 'hidden');
    await waitForIdle(page);
    await expect(page.locator('#cameraStatus')).toHaveAttribute('data-state', 'hidden');
});

test('lock brackets close in on the planet, lock, then fade while zooming', async ({ page }) => {
    await flyTo(page, 'Earth');
    await page.evaluate(() => {
        const element = document.getElementById('lockBrackets');
        const label = element.querySelector('.bracket-label');
        window.__bracketLog = [];
        window.__bracketLabels = [];
        const record = () => window.__bracketLog.push({ state: element.dataset.state, size: parseFloat(element.style.width) || null });
        new MutationObserver(record).observe(element, { attributes: true, attributeFilter: ['data-state', 'style'] });
        new MutationObserver(() => window.__bracketLabels.push(label.textContent)).observe(label, { childList: true, characterData: true, subtree: true });
    });

    await goToLevel(page, 'Renders');

    const log = await page.evaluate(() => window.__bracketLog);
    const states = log.map((entry) => entry.state).filter((state, i, all) => state !== 'selected' && state !== all[i - 1]);
    expect(states, JSON.stringify(states)).toEqual(['closing', 'locked', 'fading', 'hidden']);

    const closingSizes = log.filter((entry) => entry.state === 'closing' && entry.size !== null).map((entry) => entry.size);
    expect(closingSizes.length).toBeGreaterThan(1);
    expect(closingSizes[closingSizes.length - 1]).toBeLessThan(closingSizes[0]);

    const lockedSize = log.filter((entry) => entry.size !== null && entry.state === 'locked').pop()?.size
        ?? closingSizes[closingSizes.length - 1];
    const viewportHeight = await page.evaluate(() => window.innerHeight);
    expect(lockedSize).toBeLessThan(viewportHeight / 2);

    const labels = await page.evaluate(() => window.__bracketLabels);
    expect(labels.length).toBeGreaterThan(0);
    for (const text of labels) expect(text).toMatch(/^\[-?\d+\.\d, -?\d+\.\d, -?\d+\.\d\]$/);
    await expect(page.locator('#cameraStatus')).not.toContainText('[');
});

test('the right arrow at the renders level zooms out, flies to the next planet and zooms in on it', async ({ page }) => {
    await flyTo(page, 'Earth');
    await goToLevel(page, 'Renders');
    expect(await page.evaluate(() => window.__solar.cameraMode)).toBe('focused');

    await page.keyboard.press('ArrowRight');
    await expect.poll(() => page.evaluate(() => window.__solar.cameraMode), { timeout: 90_000 }).toBe('focused');
    expect(await page.evaluate(() => window.__solar.planet)).toBe(4);
    await expect(page.locator('#name')).toHaveText('Saturn');
    await expect(page.locator('#inspekcja')).toBeVisible();
    expect(await page.evaluate(() => window.__solar.fov)).toBeCloseTo(10);
});

test('System level flies back to the orbit around the sun and locks renders', async ({ page }) => {
    await flyTo(page, 'Saturn');
    await goToLevel(page, 'System');
    expect(await page.evaluate(() => window.__solar.cameraMode)).toBe('overview');
    expect(await page.evaluate(() => window.__solar.planet)).toBe(0);
    await expect(levelButton(page, 'Renders')).toBeDisabled();
});

test('Gallery shows every image from all planets', async ({ page }) => {
    await page.getByRole('button', { name: 'Gallery' }).click();
    await expect(page.locator('#masterGalleryDialog')).toBeVisible();
    await expect(page.locator('#masterGalleryGrid img')).toHaveCount(16);
});

test('Escape closes the gallery', async ({ page }) => {
    await page.getByRole('button', { name: 'Gallery' }).click();
    await expect(page.locator('#masterGalleryDialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#masterGalleryDialog')).not.toBeVisible();
});

test('Commission goes through its steps and Escape closes it', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.getByRole('button', { name: 'Gallery' }).click();
    await page.locator('#masterGalleryGrid img').nth(7).click();
    await page.locator('#galleryImageDialog').getByRole('button', { name: 'I want one like this' }).click();
    const dialog = page.locator('#commissionDialog');
    await expect(dialog).toContainText('Earth, render 3 of 8');
    await dialog.getByRole('button', { name: 'Copy and continue' }).click();
    await expect(dialog).toContainText('Your brief is copied');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^Reference: Earth, render 3 of 8\nPurpose/);
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect(dialog.getByRole('heading', { name: 'What happens next' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(page.locator('#galleryImageDialog')).toBeVisible();
});

test('graphics switch to low and keep the canvas', async ({ page }) => {
    await page.getByRole('button', { name: 'Graphics: high' }).click();
    await expect(page.getByRole('button', { name: 'Graphics: low' })).toBeVisible();
    await expect(page.locator('#container3D canvas')).toBeVisible();
});

test('Enter goes closer and Escape goes back one level at a time', async ({ page }) => {
    await page.evaluate(() => document.activeElement.blur());
    await flyTo(page, 'Venus');
    await page.evaluate(() => document.activeElement.blur());
    const mode = () => page.evaluate(() => window.__solar.cameraMode);
    await page.keyboard.press('Enter');
    await waitForIdle(page);
    expect(await mode()).toBe('focused');
    await page.keyboard.press('Escape');
    await waitForIdle(page);
    expect(await mode()).toBe('follow');
    await page.keyboard.press('Escape');
    await waitForIdle(page);
    expect(await mode()).toBe('overview');
});
