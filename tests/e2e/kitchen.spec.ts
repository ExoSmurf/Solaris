import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { boxOf, openApp, waitForIdle } from './helpers.ts';

const slow = { timeout: 60_000 };

/** Without a graphics card the kitchen draws a frame in seconds, so the window is small and the tests may take longer. */
test.use({ viewport: { width: 1200, height: 675 } });
test.setTimeout(240_000);

const kitchen = (page: Page) => page.locator('#kitchenDialog');
const commission = (page: Page) => page.locator('#commissionDialog');

async function openKitchen(page: Page) {
    await openApp(page);
    await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Commission' }).click();
    await commission(page).getByRole('button', { name: /Hard to describe/ }).click();
    await expect(kitchen(page).getByRole('button', { name: 'Serve' })).toBeVisible(slow);
    await expect.poll(() => kitchen(page).locator('[data-lesson=title]').evaluate((node) => getComputedStyle(node).opacity), slow).toBe('1');
}

test('cooks a world, orders it and takes it to the brief', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await openKitchen(page);
    const dialog = kitchen(page);

    await dialog.getByRole('button', { name: 'Atoll' }).click();
    const undo = dialog.getByRole('button', { name: 'Undo' });
    await expect(undo).toHaveAttribute('aria-disabled', 'false');

    await dialog.locator('[data-tool=sand]').click({ button: 'right' });
    await dialog.getByRole('button', { name: 'Red sand' }).click();
    const { width, height } = await boxOf(dialog);
    await page.mouse.move(width / 2 + 160, height / 2);
    await page.mouse.down();
    await expect(dialog.getByRole('region', { name: 'Your world' })).toContainText('red sand', slow);
    await page.mouse.up();
    await page.keyboard.press('Control+z');
    await expect(dialog.getByRole('region', { name: 'Your world' })).not.toContainText('red sand', slow);

    await dialog.getByRole('button', { name: 'Surprise me' }).click();
    const name = await dialog.getByRole('region', { name: 'Your world' }).getByRole('heading').innerText();
    await dialog.getByRole('button', { name: 'Serve' }).click();
    await dialog.getByRole('button', { name: 'Add to my brief' }).click();
    await expect(dialog).toBeHidden(slow);

    await expect(commission(page)).toContainText(name);
    await commission(page).getByRole('button', { name: 'Copy and continue' }).click();
    const picture = commission(page).getByRole('img', { name: `${name}, cooked in the kitchen` });
    await expect(picture).toBeVisible();
    expect(await picture.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(900);
    await commission(page).getByRole('button', { name: 'Close' }).click();
    await waitForIdle(page);
    expect(errors).toEqual([]);
});

test('a world served right after painting keeps its name', async ({ page }) => {
    await openKitchen(page);
    const dialog = kitchen(page);
    const { width, height } = await boxOf(dialog);
    await page.mouse.move(width / 2, height / 2);
    await page.mouse.down();
    await expect(dialog.getByRole('region', { name: 'Your world' })).toContainText('meadow', slow);
    await page.mouse.up();
    await dialog.getByRole('button', { name: 'Serve' }).click();
    await page.waitForTimeout(1500);
    await expect(dialog.getByRole('heading', { level: 2 })).not.toBeEmpty();
});

test('a link to the kitchen opens it without any click', async ({ page }) => {
    await page.goto('/commission?test&kitchen');
    await expect(page.locator('#entryScreen')).toBeVisible();
    await expect(page.locator('.entry-buttons')).toBeHidden();
    await expect(commission(page)).toBeHidden();
    await expect(kitchen(page).getByRole('button', { name: 'Serve' })).toBeVisible(slow);
    expect(new URL(page.url()).search).toBe('?test&kitchen');
    await kitchen(page).getByRole('button', { name: 'Back to the brief' }).click();
    await expect(kitchen(page)).toBeHidden();
    await expect(commission(page)).toBeVisible();
    expect(new URL(page.url()).search).toBe('?test');
});

test('Escape closes the list of blocks first, then the kitchen, then the commission', async ({ page }) => {
    await openKitchen(page);
    const dialog = kitchen(page);
    await dialog.getByRole('button', { name: 'More kinds: Rock' }).click();
    await expect(dialog.getByRole('button', { name: 'Deepslate' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog.getByRole('button', { name: 'Deepslate' })).toBeHidden();
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(commission(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(commission(page)).toBeHidden();
    await waitForIdle(page);
    expect(await page.evaluate(() => window.__solar.camera.near)).toBe(1);
});

test('coming back right after an order lets the visitor order again', async ({ page }) => {
    await openKitchen(page);
    const order = kitchen(page).getByRole('button', { name: 'Add to my brief' });
    await kitchen(page).getByRole('button', { name: 'Serve' }).click();
    await order.click();
    await page.keyboard.press('Escape');
    await expect(kitchen(page)).toBeHidden();
    await commission(page).getByRole('button', { name: /Hard to describe|Change/ }).click();
    await expect(order).toBeEnabled(slow);
    await order.click();
    await expect(commission(page).getByRole('button', { name: 'Change' })).toBeVisible(slow);
});

test('Gallery can be opened from the commission window', async ({ page }) => {
    await openApp(page);
    const gallery = page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Gallery' });
    const place = await boxOf(gallery);
    await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Commission' }).click();
    const copy = commission(page).getByRole('button', { name: 'Gallery' });
    await expect(copy).toBeVisible();
    const over = await boxOf(copy);
    expect([over.x, over.y]).toEqual([expect.closeTo(place.x, 0), expect.closeTo(place.y, 0)]);
    await copy.click();
    await expect(page.locator('#galleryDialog')).toBeVisible();
    await expect(commission(page)).toBeHidden();
    expect(new URL(page.url()).pathname).toBe('/gallery');
    await page.keyboard.press('Escape');
    await expect(page.locator('#galleryDialog')).toBeHidden();
    await waitForIdle(page);
});

test('the city is drawn also when the commission opens over a full size render', async ({ page }) => {
    await openApp(page);
    await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Gallery' }).click();
    await page.getByRole('button', { name: 'Open Earth, render 3 of 8' }).click();
    await page.locator('#galleryViewer').getByRole('button', { name: 'I want one like this' }).click();
    await page.locator('#galleryViewer').getByRole('button', { name: 'Commission (1)' }).click();
    await page.evaluate(() => {
        const { scene } = window.__solar;
        const counted = window as unknown as { drawn: number };
        counted.drawn = 0;
        scene.onAfterRender = () => { counted.drawn += 1; };
    });
    await expect.poll(() => page.evaluate(() => (window as unknown as { drawn: number }).drawn), slow).toBeGreaterThan(3);
});

test('Reviews leads to the stars, also from the commission window', async ({ page }) => {
    await openApp(page);
    await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Commission' }).click();
    await commission(page).getByRole('button', { name: 'Reviews' }).click();
    await expect(commission(page)).toBeHidden();
    await expect.poll(() => page.evaluate(() => window.__solar.cameraMode), { timeout: 60_000 }).toBe('stars');
    expect(new URL(page.url()).pathname).toBe('/reviews');
});

test('the kitchen fits a tablet and a screen shortened by browser bars, and the plate still takes a press', async ({ page }) => {
    await openKitchen(page);
    const dialog = kitchen(page);
    for (const [width, height] of [[1180, 820], [1180, 700], [820, 1180], [820, 1060]]) {
        await page.setViewportSize({ width, height });
        await expect.poll(async () => {
            const box = await boxOf(dialog);
            return [Math.round(box.x), Math.round(box.y), Math.round(box.width), Math.round(box.height)];
        }).toEqual([0, 0, width, height]);
        const outside = await dialog.evaluate((node) => {
            const screen = { width: innerWidth, height: innerHeight };
            return [...node.querySelectorAll('button')].filter((button) => {
                const { left, top, right, bottom, width: w, height: h } = button.getBoundingClientRect();
                return w > 0 && h > 0 && (left < -0.5 || top < -0.5 || right > screen.width + 0.5 || bottom > screen.height + 0.5);
            }).map((button) => button.getAttribute('aria-label') ?? button.textContent ?? '');
        });
        expect(outside, `${width}x${height}`).toEqual([]);
        if (width <= 900) {
            const covered = await dialog.evaluate((node) => {
                const buttons = [...node.querySelectorAll('button')].filter((button) => {
                    const { width: w, height: h } = button.getBoundingClientRect();
                    return w > 0 && h > 0;
                });
                return buttons.flatMap((button) => {
                    const r = button.getBoundingClientRect();
                    const inset = Math.min(3, r.width / 4, r.height / 4);
                    const points = [
                        [r.left + r.width / 2, r.top + r.height / 2],
                        [r.left + inset, r.top + inset],
                        [r.right - inset, r.top + inset],
                        [r.left + inset, r.bottom - inset],
                        [r.right - inset, r.bottom - inset],
                    ];
                    const blocked = points.some(([x, y]) => {
                        const hit = document.elementFromPoint(x, y);
                        return !hit || (hit !== button && !button.contains(hit) && !hit.contains(button));
                    });
                    return blocked ? [button.getAttribute('aria-label') ?? button.textContent ?? ''] : [];
                });
            });
            expect(covered, `${width}x${height}`).toEqual([]);
        }
        await expect.poll(async () => {
            const state = await page.evaluate(async () => {
                const path = '/src/lib/uiScale.ts';
                const { uiScale } = await import(path) as { uiScale: () => number };
                const container = document.getElementById('container3D');
                return {
                    css: parseFloat(getComputedStyle(document.documentElement).fontSize) / 10,
                    js: uiScale(),
                    container: [container?.clientWidth ?? 0, container?.clientHeight ?? 0],
                };
            });
            return { matches: Math.abs(state.css - state.js) < 1e-5, container: state.container };
        }, `${width}x${height}`).toEqual({ matches: true, container: [width, height] });
    }
    await page.setViewportSize({ width: 1180, height: 700 });
    await page.waitForTimeout(500);
    const { width, height } = await boxOf(dialog);
    await page.mouse.move(width / 2, height / 2);
    await page.mouse.down();
    await expect(dialog.getByRole('region', { name: 'Your world' })).toContainText('meadow', slow);
    await page.mouse.up();
});
