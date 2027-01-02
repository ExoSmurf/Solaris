import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { boxOf, openApp, waitForIdle, waitForOverlayGone, waitForWarpDone, otherSystemButton, levelButton, worldButton, flyTo, goToLevel } from './helpers.ts';

const historyState = (page: Page) => page.evaluate(() => history.state);

async function openGalleryImage(page: Page) {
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
        let release = () => {};
        const held = new Promise<void>((resolve) => { release = resolve; });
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

    test('a scene that cannot start shows the WebGL error screen instead of a black page', async ({ page }) => {
        await page.addInitScript(() => {
            const getContext = HTMLCanvasElement.prototype.getContext;
            let contexts = 0;
            HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: Parameters<typeof getContext>) {
                if (String(args[0]) !== 'webgl2') return getContext.apply(this, args);
                contexts += 1;
                return contexts === 1 ? getContext.apply(this, args) : null;
            } as typeof getContext;
        });
        await page.goto('/?test');
        await expect(page.locator('#errorScreen')).toContainText('needs WebGL');
    });

    test('without workers there is no city, but the page and the commission window work', async ({ page }) => {
        await page.addInitScript(() => {
            window.Worker = class {
                constructor() { throw new DOMException('blocked', 'SecurityError'); }
            } as unknown as typeof Worker;
        });
        await openApp(page);
        await page.getByRole('button', { name: 'Commission', exact: true }).click();
        await expect(page.locator('#commissionDialog')).toBeVisible();
        await page.waitForTimeout(500);
        expect(await page.evaluate(() => window.__solar.transitionComplete)).toBe(true);
        await page.keyboard.press('Escape');
        await flyTo(page, 'Venus');
        await expect(page.locator('#errorScreen')).toHaveCount(0);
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

    test('after Back and Forward one Close closes the reopened image', async ({ page }) => {
        await openGalleryImage(page);
        await page.goBack();
        await expect(page.locator('#galleryViewer')).toBeHidden();
        await page.goForward();
        await page.getByRole('button', { name: /^Open Venus, render 1/ }).click();
        await page.locator('#galleryViewer').getByRole('button', { name: 'Close' }).click();
        await expect(page.locator('#galleryViewer')).toBeHidden();
        await expect(page.locator('#galleryDialog')).toBeVisible();
        expect(await historyState(page)).toEqual({ dialogDepth: 1 });
    });

    test('Fly there waits until the camera is back from the city', async ({ page }) => {
        await openGalleryImage(page);
        await page.locator('#galleryViewer').getByRole('button', { name: 'I want one like this' }).click();
        await page.locator('#galleryViewer').getByRole('button', { name: 'Commission (1)' }).click();
        await expect.poll(() => page.locator('#cityLabel').evaluate((node) => node.style.getPropertyValue('--shown')), { timeout: 30_000 }).toBe('1.000');
        await page.keyboard.press('Escape');
        await expect(page.locator('#commissionDialog')).toBeHidden();
        await page.keyboard.press('Escape');
        await expect(page.locator('#galleryViewer')).toBeHidden();
        await page.getByRole('region', { name: 'Earth' }).getByRole('button', { name: 'Fly there' }).click();
        expect(await page.evaluate(() => window.__solar.transitionComplete)).toBe(false);
        await expect.poll(() => page.evaluate(() => window.__solar.planet), { timeout: 60_000 }).toBe(2);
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
        let release = () => {};
        const held = new Promise<void>((resolve) => { release = resolve; });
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
        const frame = await boxOf(image.locator('..'));
        const { width, height } = page.viewportSize()!;
        expect(frame.x).toBeGreaterThan(40);
        expect(frame.y).toBeGreaterThan(40);
        expect(Math.abs(frame.x * 2 + frame.width - width)).toBeLessThan(2);
        expect(Math.abs(frame.y * 2 + frame.height - height)).toBeLessThan(2);
        await page.mouse.move(width / 2, height / 2);
        await page.mouse.wheel(0, -100);
        await expect.poll(async () => (await boxOf(image)).width).toBeGreaterThan(frame.width * 1.1);
        const zoomed = await boxOf(image);
        expect(Math.abs(zoomed.x + zoomed.width / 2 - width / 2)).toBeLessThan(2);
        expect((await boxOf(image.locator('..'))).width).toBeCloseTo(frame.width, 0);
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

test('Enter views the renders after a mouse click on a planet in the dock, and a button reached with Tab still works', async ({ page }) => {
    await openApp(page);
    await waitForOverlayGone(page);
    await flyTo(page, 'Venus');
    await page.keyboard.press('Enter');
    await expect.poll(() => page.evaluate(() => window.__solar.cameraMode)).toBe('focused');
    await page.getByRole('button', { name: 'Render 2', exact: true }).click();
    await page.keyboard.press('Enter');
    await expect(page.locator('#planetViewer')).toContainText('2 / 5');
    await page.keyboard.press('Escape');
    await expect(page.locator('#planetViewer')).toBeHidden();
    await goToLevel(page, 'Planet');
    await worldButton(page, 'Venus').focus();
    await page.keyboard.press('Tab');
    await expect(worldButton(page, 'Earth')).toBeFocused();
    await page.keyboard.press('Enter');
    await waitForIdle(page);
    expect(await page.evaluate(() => [window.__solar.planet, window.__solar.cameraMode])).toEqual([2, 'follow']);
    await expect(worldButton(page, 'Earth')).toBeFocused();
});

test('the picture gets sharper when the window moves to a denser screen, up to the limit', async ({ page }) => {
    await openApp(page);
    const low = page.getByRole('button', { name: 'Graphics: low' });
    if (await low.isVisible()) await low.click();
    await expect(page.getByRole('button', { name: 'Graphics: high' })).toBeVisible();
    const session = await page.context().newCDPSession(page);
    const width = () => page.evaluate(() => window.__solar.renderer.domElement.width);
    for (const [density, expected] of [[1.25, 2000], [2, 2400], [1, 1600]]) {
        await session.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: density, mobile: false });
        await page.evaluate(() => window.dispatchEvent(new Event('resize')));
        await expect.poll(width).toBe(expected);
    }
});

test.describe('touch', () => {
    test.use({ hasTouch: true });

    test('a tap chooses a planet, a drag and a pinch do not', async ({ page }) => {
        test.slow();
        await openApp(page);
        await waitForOverlayGone(page);
        const session = await page.context().newCDPSession(page);
        const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...touchPoints: { x: number; y: number; id: number }[]) =>
            session.send('Input.dispatchTouchEvent', { type, touchPoints });
        const planet = () => page.evaluate(() => window.__solar.planet);
        const findPlanet = async () => {
            for (let y = 200; y < 700; y += 40) {
                for (let x = 300; x < 1300; x += 40) {
                    await page.mouse.move(x, y);
                    await page.evaluate(() => new Promise((resolve) => { requestAnimationFrame(() => requestAnimationFrame(resolve)); }));
                    if (await page.locator('#targetReticle').getAttribute('data-state') !== 'hover') continue;
                    await page.mouse.move(800, 2);
                    return { x, y, id: 0 };
                }
            }
            throw new Error('There is no planet on the screen');
        };

        const start = await findPlanet();
        await touch('touchStart', { ...start, x: start.x - 200 });
        await touch('touchMove', { ...start, x: start.x - 100 });
        await touch('touchMove', start);
        await touch('touchEnd');
        await page.waitForTimeout(200);
        expect(await planet()).toBe(0);

        const second = { ...await findPlanet(), id: 1 };
        const first = { x: second.x + 200, y: second.y, id: 0 };
        await touch('touchStart', first);
        await touch('touchStart', first, second);
        await touch('touchMove', { ...first, x: first.x + 40 }, second);
        await touch('touchEnd', second);
        await touch('touchEnd');
        await page.waitForTimeout(200);
        expect(await planet()).toBe(0);

        const { x, y } = await findPlanet();
        await page.touchscreen.tap(x, y);
        await expect.poll(planet).toBeGreaterThan(0);
    });
});

test('keyboard hints show only without a touch screen', async ({ page, browser }) => {
    await openApp(page);
    await expect(page.locator('footer kbd').first()).toBeVisible();
    await page.close();

    const tablet = await browser.newPage({ viewport: { width: 1180, height: 820 }, isMobile: true, hasTouch: true });
    await openApp(tablet);
    await expect(tablet.getByRole('button', { name: /^Graphics/ })).toBeVisible();
    await expect(tablet.locator('footer kbd').first()).toBeHidden();
    await tablet.close();
});
