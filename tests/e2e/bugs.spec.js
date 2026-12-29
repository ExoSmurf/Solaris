import { test, expect } from '@playwright/test';
import { openApp, waitForIdle, waitForOverlayGone, waitForWarpDone, otherSystemButton, levelButton, worldButton, flyTo, goToLevel } from './helpers.js';

const historyState = (page) => page.evaluate(() => history.state);

async function openGalleryImage(page) {
    await page.getByRole('button', { name: 'Gallery' }).click();
    await page.locator('#masterGalleryGrid img').first().click();
    await expect(page.locator('#galleryImageDialog')).toBeVisible();
}

test.describe('loading failures', () => {
    test('a model that fails to load shows an error instead of loading forever', async ({ page }) => {
        await page.route('**/saturn.gltf', (route) => route.abort());
        await page.goto('/?test');
        await expect(page.locator('#errorScreen')).toBeVisible();
        await expect(page.locator('#errorScreen')).toContainText('did not load');
        await expect(page.locator('#errorRetry')).toBeVisible();
    });

    test('gallery works while planets are still loading, Start waits for them', async ({ page }) => {
        let release;
        const held = new Promise((resolve) => { release = resolve; });
        await page.route('**/saturn.gltf', async (route) => {
            await held;
            await route.continue();
        });
        await page.goto('/?test');
        await expect(page.locator('.entry-status')).toContainText('Loading Saturn');
        await expect(page.locator('#entryStart')).toBeDisabled();
        await expect(page.locator('#entryScreen')).toHaveCSS('background-color', 'rgb(0, 0, 0)');
        await expect(page.getByRole('navigation', { name: 'Worlds' })).toBeHidden();
        await page.locator('#entryScreen').getByText('Gallery').click();
        await expect(page.locator('#masterGalleryGrid img').first()).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.locator('#masterGalleryDialog')).toBeHidden();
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
        await expect(page.locator('#galleryImageDialog')).toBeHidden();
        await expect(page.locator('#masterGalleryDialog')).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.locator('#masterGalleryDialog')).toBeHidden();
        expect(await historyState(page)).toBeNull();
    });

    test('Back closes only the image and Forward does not close the gallery', async ({ page }) => {
        await openGalleryImage(page);
        await page.goBack();
        await expect(page.locator('#galleryImageDialog')).toBeHidden();
        await expect(page.locator('#masterGalleryDialog')).toBeVisible();
        await page.goForward();
        await expect(page.locator('#masterGalleryDialog')).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.locator('#masterGalleryDialog')).toBeHidden();
    });

    test('X removes the history entry, so Back does not need an extra press', async ({ page }) => {
        await openGalleryImage(page);
        await page.locator('#naviHoldersDialogImg svg').click();
        await expect(page.locator('#galleryImageDialog')).toBeHidden();
        await page.locator('#naviHoldersMaster svg').click();
        await expect(page.locator('#masterGalleryDialog')).toBeHidden();
        expect(await historyState(page)).toBeNull();
    });

    test('a slow high-res image does not replace the next one', async ({ page }) => {
        let release;
        const held = new Promise((resolve) => { release = resolve; });
        await page.getByRole('button', { name: 'Gallery' }).click();
        const firstHighRes = await page.evaluate(() => {
            return document.querySelector('#masterGalleryGrid img').src.replace('.webp', '2.webp');
        });
        await page.route(firstHighRes, async (route) => {
            await held;
            await route.continue();
        });
        await page.locator('#masterGalleryGrid img').first().click();
        await page.locator('#naviHoldersDialogImg svg').click();
        await expect(page.locator('#galleryImageDialog')).toBeHidden();
        await page.locator('#masterGalleryGrid img').nth(1).click();
        const second = await page.locator('#masterGalleryGrid img').nth(1).getAttribute('src');
        const viewer = page.locator('#galleryImageDialogImg');
        await expect(viewer).toHaveAttribute('src', new RegExp(`${second.split('/').pop().replace('.webp', '2.webp')}$`));
        const late = page.waitForResponse(firstHighRes);
        release();
        await (await late).finished();
        await page.waitForTimeout(300);
        await expect(viewer).toHaveAttribute('src', new RegExp(`${second.split('/').pop().replace('.webp', '2.webp')}$`));
    });
});

test('slide number survives closing the dialog and zoom keeps the image in place', async ({ page }) => {
    await openApp(page);
    await waitForOverlayGone(page);
    await flyTo(page, 'Venus');
    await goToLevel(page, 'Renders');
    await page.locator('#zdjecia .slides.wyswietlanie').click();
    await page.locator('#svgRight2').click();
    await expect(page.locator('#zdjecia .slides').nth(1)).toHaveClass(/wyswietlanie/);

    const image = page.locator('#dialogImg');
    await expect(image).toHaveAttribute('src', /2\.webp$/);
    const center = async () => {
        const box = await image.boundingBox();
        return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    await page.waitForTimeout(500);
    const before = await center();
    await page.mouse.move(before.x, before.y);
    await page.mouse.wheel(0, -100);
    await page.waitForTimeout(400);
    const after = await center();
    expect(Math.abs(after.x - before.x)).toBeLessThan(2);
    expect(Math.abs(after.y - before.y)).toBeLessThan(2);

    await page.keyboard.press('Escape');
    await expect(page.locator('#dialogee')).toBeHidden();
    await page.locator('#svgRight').click();
    await expect(page.locator('#zdjecia .slides').nth(2)).toHaveClass(/wyswietlanie/);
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
