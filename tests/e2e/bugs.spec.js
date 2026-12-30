import { test, expect } from '@playwright/test';
import { openApp, waitForIdle, waitForOverlayGone, waitForWarpDone, otherSystemButton, levelButton, worldButton, flyTo, goToLevel } from './helpers.js';

const historyState = (page) => page.evaluate(() => history.state);

async function openGalleryImage(page) {
    await page.getByRole('button', { name: 'Gallery' }).click();
    await page.getByRole('button', { name: /^Open Venus, render 1/ }).click();
    await expect(page.locator('#galleryViewer')).toBeVisible();
}

test.describe('loading failures', () => {
    test('a model that fails to load shows an error instead of loading forever', async ({ page }) => {
        await page.route('**/earth/model.gltf', (route) => route.abort());
        await page.goto('/?test');
        await expect(page.locator('#errorScreen')).toBeVisible();
        await expect(page.locator('#errorScreen')).toContainText('did not load');
        await expect(page.locator('#errorRetry')).toBeVisible();
    });

    test('gallery works while planets are still loading, Start waits for them', async ({ page }) => {
        let release;
        const held = new Promise((resolve) => { release = resolve; });
        await page.route('**/earth/model.gltf', async (route) => {
            await held;
            await route.continue();
        });
        await page.goto('/?test');
        await expect(page.locator('.entry-status')).toContainText('Loading Earth');
        await expect(page.locator('#entryStart')).toBeDisabled();
        await expect(page.locator('#entryScreen')).toHaveCSS('background-color', 'rgb(0, 0, 0)');
        await expect(page.getByRole('navigation', { name: 'Worlds' })).toBeHidden();
        await page.locator('#entryScreen').getByText('Gallery').click();
        await expect(page.getByRole('button', { name: /^Open Venus, render 1/ })).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.locator('#galleryDialog')).toBeHidden();
        release();
        await expect(page.locator('#entryStart')).toBeEnabled({ timeout: 60_000 });
        expect(await page.evaluate(() => window.__solar.cameraMode)).toBe('intro');
        await page.locator('#entryStart').click();
        await waitForIdle(page);
        expect(await page.evaluate(() => window.__solar.cameraMode)).toBe('overview');
        await expect(page.locator('#entryScreen')).toBeHidden();
        await expect(page.getByRole('navigation', { name: 'Worlds' })).toBeVisible();
    });

    test('the entry screen is visible in a narrow window', async ({ page }) => {
        await page.setViewportSize({ width: 900, height: 700 });
        await page.goto('/?test');
        await expect(page.locator('#entryStart')).toBeVisible();
    });

    test('the WebGL error screen is visible in a narrow window', async ({ page }) => {
        await page.setViewportSize({ width: 800, height: 700 });
        await page.goto('/?forceError=webgl');
        await expect(page.locator('#errorScreen')).toBeVisible();
        await page.locator('#errorRetry').click({ trial: true });
    });
});

test.describe('dialogs', () => {
    test.beforeEach(async ({ page }) => {
        await openApp(page);
        await waitForOverlayGone(page);
    });

    test('Escape closes only the image, a second Escape closes the gallery', async ({ page }) => {
        await openGalleryImage(page);
        await page.keyboard.press('Escape');
        await expect(page.locator('#galleryViewer')).toBeHidden();
        await expect(page.locator('#galleryDialog')).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.locator('#galleryDialog')).toBeHidden();
        expect(await historyState(page)).toEqual({ dialogDepth: 0 });
    });

    test('Back closes only the image and Forward does not close the gallery', async ({ page }) => {
        await openGalleryImage(page);
        await page.goBack();
        await expect(page.locator('#galleryViewer')).toBeHidden();
        await expect(page.locator('#galleryDialog')).toBeVisible();
        await page.goForward();
        await expect(page.locator('#galleryDialog')).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.locator('#galleryDialog')).toBeHidden();
    });

    for (const [button, id] of [['Gallery', 'galleryDialog'], ['Commission', 'commissionDialog']]) {
        test(`${button} takes the focus when it opens and gives it back`, async ({ page }) => {
            const opener = page.getByRole('button', { name: button, exact: true });
            await opener.click();
            await expect(page.locator(`#${id} :focus`)).toHaveCount(1);
            await page.keyboard.press('Escape');
            await expect(opener).toBeFocused();
        });
    }

    test('X removes the history entry, so Back does not need an extra press', async ({ page }) => {
        await openGalleryImage(page);
        await page.locator('#galleryViewer').getByRole('button', { name: 'Close' }).click();
        await expect(page.locator('#galleryViewer')).toBeHidden();
        await page.locator('#galleryDialog').getByRole('button', { name: 'Close' }).click();
        await expect(page.locator('#galleryDialog')).toBeHidden();
        expect(await historyState(page)).toEqual({ dialogDepth: 0 });
    });

    test('a slow high-res image does not replace the next one', async ({ page }) => {
        let release;
        const held = new Promise((resolve) => { release = resolve; });
        await page.route('**/salt-flat-canyon-ridge-hd.webp', async (route) => {
            await held;
            await route.continue();
        });
        await openGalleryImage(page);
        await page.locator('#galleryViewer').getByRole('button', { name: 'Next render' }).click();
        const image = page.getByAltText('Venus, render 2 of 5');
        await expect(image).toHaveAttribute('src', /salt-flat-buttes-hd\.webp$/);
        release();
        await page.waitForTimeout(500);
        await expect(image).toHaveAttribute('src', /salt-flat-buttes-hd\.webp$/);
    });

    test('a render never fills the whole window and zoom stays in its frame', async ({ page }) => {
        await openGalleryImage(page);
        const image = page.getByAltText('Venus, render 1 of 5');
        await page.locator('#galleryViewer').evaluate((dialog) => Promise.all(dialog.getAnimations({ subtree: true }).map(({ finished }) => finished)));
        const frame = await image.locator('..').boundingBox();
        const { width, height } = page.viewportSize();
        expect(frame.x).toBeGreaterThan(40);
        expect(frame.y).toBeGreaterThan(40);
        expect(Math.abs(frame.x * 2 + frame.width - width)).toBeLessThan(2);
        expect(Math.abs(frame.y * 2 + frame.height - height)).toBeLessThan(2);
        await page.mouse.move(width / 2, height / 2);
        await page.mouse.wheel(0, -100);
        await expect.poll(async () => (await image.boundingBox()).width).toBeGreaterThan(frame.width * 1.1);
        const zoomed = await image.boundingBox();
        expect(Math.abs(zoomed.x + zoomed.width / 2 - width / 2)).toBeLessThan(2);
        expect((await image.locator('..').boundingBox()).width).toBeCloseTo(frame.width, 0);
    });
});

test('the render chosen in full size stays after closing it', async ({ page }) => {
    await openApp(page);
    await waitForOverlayGone(page);
    await flyTo(page, 'Venus');
    await goToLevel(page, 'Renders');
    await page.getByRole('button', { name: 'Full size', exact: true }).click();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('#planetViewer')).toContainText('2 / 5');
    await page.keyboard.press('Escape');
    await expect(page.locator('#planetViewer')).toBeHidden();
    expect(await page.evaluate(() => window.__solar.cameraMode)).toBe('focused');
    await expect(page.getByRole('button', { name: 'Render 2', exact: true })).toHaveAttribute('aria-current', 'true');
});

test('navigation is locked and the dock hides for the whole warp', async ({ page }) => {
    await openApp(page);
    await waitForOverlayGone(page);
    await otherSystemButton(page).click();
    await expect(levelButton(page, 'System')).toHaveAttribute('aria-disabled', 'true');
    await expect(page.getByRole('navigation', { name: 'Worlds' })).toHaveCSS('opacity', '0', { timeout: 20_000 });
    await expect.poll(() => page.evaluate(() => window.__solar.system), { timeout: 60_000 }).toBe(2);
    await waitForWarpDone(page);
    await expect(worldButton(page, 'Pyrox')).toHaveAttribute('aria-disabled', 'false');
    await expect(page.getByRole('navigation', { name: 'Worlds' })).toHaveCSS('opacity', '1');
});
