import type { Locator, Page } from '@playwright/test';

export const SEEDED_RANDOM = () => {
    let seed = 1;
    Math.random = () => {
        seed = (seed + 0x6d2b79f5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
};

/** Opens the page and waits for the first flight. The main page gets no photos from NASA, so the tests do not depend on it. */
export async function openApp(page: Page, path = '/') {
    if (path === '/') await page.route('https://images-api.nasa.gov/**', (route) => route.fulfill({ json: { collection: { items: [] } } }));
    await page.addInitScript(SEEDED_RANDOM);
    await page.goto(`${path}?test`);
    await page.waitForFunction(
        () => window.__solar?.loaded,
    );
    await page.locator('#entryStart').click();
    await waitForIdle(page);
}

export async function waitForIdle(page: Page) {
    await page.waitForFunction(
        () => window.__solar.transitionComplete,
        null,
        { timeout: 60_000 },
    );
}

export async function waitForWarpDone(page: Page) {
    await page.waitForFunction(() => window.__solar.warping === false, null, { timeout: 60_000 });
}

export async function waitForOverlayGone(page: Page) {
    await page.waitForFunction(() => getComputedStyle(document.getElementById('entryScreen')!).visibility === 'hidden', null, { timeout: 60_000 });
}

/**
 * Place and size of an element that has to be on the page.
 */
export async function boxOf(locator: Locator) {
    const box = await locator.boundingBox();
    if (!box) throw new Error(`${locator} is not visible`);
    return box;
}

const dock = (page: Page) => page.getByRole('navigation', { name: 'Worlds' });

export function worldNames(page: Page) {
    return dock(page).locator('img + span').allTextContents();
}

export function worldButton(page: Page, name: string) {
    return dock(page).getByRole('button', { name: new RegExp(`^${name},`) });
}

export function otherSystemButton(page: Page) {
    return dock(page).getByRole('button', { name: /system$/ }).last();
}

/** Button of a level. The closest one has another name at planets without renders. */
export function levelButton(page: Page, name: string) {
    return page.getByRole('navigation', { name: 'Zoom level' }).getByRole('button', { name: name === 'Renders' ? /^(Renders|Close up)/ : new RegExp(`^${name}`) });
}

export async function flyTo(page: Page, name: string) {
    await worldButton(page, name).click();
    await waitForIdle(page);
}

export async function goToLevel(page: Page, name: string) {
    await levelButton(page, name).click();
    await waitForIdle(page);
}
