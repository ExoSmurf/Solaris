import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, test } from '@playwright/test';
import { shapes } from '../../src/config/kitchen.ts';
import { readHeights } from '../../src/scene/kitchen/heights.ts';
import { createPlateWorld } from '../../src/scene/kitchen/plateWorld.ts';
import { recipes } from '../../src/scene/kitchen/recipes.ts';
import { packLink } from '../../src/scene/kitchen/worldLink.ts';
import type { WorldLog } from '../../src/scene/kitchen/worldLog.ts';
import { boxOf, openApp, waitForIdle } from './helpers.ts';

const slow = { timeout: 60_000 };

test.use({ viewport: { width: 1200, height: 675 } });
test.setTimeout(240_000);

async function cherryLink() {
    const read = (name: string) => readFileSync(new URL(`../../public/kitchen/${name}`, import.meta.url));
    const files = { heights: readHeights(gunzipSync(read('shapes.dat'))), models: JSON.parse(read('props.json').toString()) };
    const recipe = recipes.findIndex(({ name }) => name === 'Cherry season');
    const shape = shapes.findIndex(({ name }) => name === 'Volcano');
    const log: WorldLog = { shape, recipe, seed: 77, strokes: [] };
    const plate = createPlateWorld(files);
    for (const _ of plate.remake(log)) void _;
    return (await packLink(plate, { shape, log }, files)).code;
}

test('a link to a cooked world opens it in the kitchen, and Undo brings back what was there', async ({ page }) => {
    const kitchen = page.locator('#kitchenDialog');
    await page.goto(`/world/${await cherryLink()}?test`);
    await expect(kitchen.getByText('Cherry season, Volcano style')).toBeVisible(slow);
    await expect(page).toHaveURL(/\/commission\?test&kitchen$/);
    await kitchen.getByRole('button', { name: 'Undo' }).click();
    await expect(kitchen.getByText('Cherry season, Volcano style')).toBeHidden(slow);
});

test('the kitchen remembers the world after the page is loaded again', async ({ page }) => {
    const kitchen = page.locator('#kitchenDialog');
    const atoll = kitchen.getByRole('button', { name: 'Atoll' });
    await page.goto('/commission?test&kitchen');
    await expect(kitchen.getByRole('button', { name: 'Serve' })).toBeVisible(slow);
    await expect(atoll).toHaveAttribute('aria-pressed', 'false');
    await atoll.click();
    await expect.poll(() => page.evaluate(() => localStorage.getItem('solaris-world')), slow).not.toBeNull();
    await page.goto('/commission?test&kitchen');
    await expect(atoll).toHaveAttribute('aria-pressed', 'true', slow);
});

test('the tab shows the planet, and the ? key opens the list of keys', async ({ page }) => {
    await openApp(page);
    await page.keyboard.press('?');
    const keys = page.locator('#shortcutsDialog');
    await expect(keys).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(keys).toBeHidden();
    await page.getByRole('button', { name: /^Venus/ }).click();
    await waitForIdle(page);
    await expect(page).toHaveTitle(/^Venus/);
    await expect(page.locator('link[rel=icon]')).toHaveAttribute('href', '/planets/venus/preview.webp');
    await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Gallery' }).click();
    await expect(page.locator('link[rel=icon]')).toHaveAttribute('href', '/icons/white-cube.png');
});

test('the link to the ISS shows the last photos from it, and Escape goes back to Earth', async ({ page }) => {
    const item = (id: string, date: string) => ({
        data: [{ nasa_id: id, title: `Photo ${id}`, description: `${id} (Dec. 1, 2026) --- Seen from above. Credit: NASA`, date_created: date }],
        links: [{ href: `https://images-assets.nasa.gov/image/${id}/${id}~small.jpg` }],
    });
    const items = [item('iss1', '2026-12-01T00:00:00Z'), item('iss3', '2026-12-03T00:00:00Z'), item('iss2', '2026-12-02T00:00:00Z')];
    await page.route('https://images-api.nasa.gov/**', (route) => route.fulfill({ json: { collection: { items } } }));
    await page.route('https://images-assets.nasa.gov/**', (route) => route.abort());
    await openApp(page, '/iss');
    const panel = page.locator('#stationPanel');
    await expect(panel.getByText('Photo iss3')).toBeVisible(slow);
    await expect(panel.getByRole('listitem')).toHaveCount(3);
    await expect(page).toHaveURL(/\/iss\?/);
    await expect(page).toHaveTitle(/^International Space Station/);
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(page.getByRole('button', { name: 'Render 1', exact: true })).toBeVisible();
    await expect(page).toHaveURL(/\/earth\?/);
});

test('the frame stays on the planet when the browser gives another height of the window, like Safari on an iPad', async ({ page }) => {
    await page.addInitScript(() => {
        const { innerHeight } = window;
        Object.defineProperty(window, 'innerHeight', { get: () => innerHeight - 90 });
    });
    await openApp(page);
    await page.getByRole('button', { name: /^Venus/ }).click();
    await waitForIdle(page);
    const middleOf = async (selector: string) => {
        const { x, y, width, height } = await boxOf(page.locator(selector));
        return [x + width / 2, y + height / 2];
    };
    const [x, y] = await middleOf('#container3D canvas');
    await expect.poll(async () => {
        const [left, top] = await middleOf('#lockBrackets');
        return Math.hypot(left - x, top - y);
    }, slow).toBeLessThan(3);
});

test('the printer gets a paper cube instead of the page, and the scene keeps its size', async ({ page }) => {
    await openApp(page);
    const canvas = page.locator('#container3D canvas');
    const before = await canvas.boundingBox();

    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('#printSheet')).toBeVisible();
    await expect(canvas).toBeHidden();
    await expect.poll(() => page.locator('#printSheet img').evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1280);

    await page.emulateMedia({ media: null });
    await expect(page.locator('#printSheet')).toBeHidden();
    expect(await canvas.boundingBox()).toEqual(before);
    expect(await canvas.evaluate((element: HTMLCanvasElement) => element.width)).toBeGreaterThan(0);
});
