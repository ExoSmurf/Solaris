export const SEEDED_RANDOM = () => {
    let seed = 1;
    Math.random = () => {
        seed = (seed + 0x6d2b79f5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
};

export async function openApp(page) {
    await page.addInitScript(SEEDED_RANDOM);
    await page.goto('/?test');
    await page.waitForFunction(
        () => window.__solar?.loaded,
    );
    await page.locator('#entryStart').click();
    await waitForIdle(page);
}

export async function waitForIdle(page) {
    await page.waitForFunction(
        () => window.__solar.transitionComplete,
        null,
        { timeout: 60_000 },
    );
}

export async function waitForWarpDone(page) {
    await page.waitForFunction(() => window.__solar.warping === false, null, { timeout: 60_000 });
}

export async function waitForOverlayGone(page) {
    await page.waitForFunction(() => getComputedStyle(document.getElementById('entryScreen')).visibility === 'hidden', null, { timeout: 60_000 });
}

const dock = (page) => page.getByRole('navigation', { name: 'Worlds' });

export function worldNames(page) {
    return dock(page).locator('img + span').allTextContents();
}

export function worldButton(page, name) {
    return dock(page).getByRole('button', { name: new RegExp(`^${name},`) });
}

export function otherSystemButton(page) {
    return dock(page).getByRole('button', { name: /system$/ }).last();
}

export function levelButton(page, name) {
    return page.getByRole('navigation', { name: 'Zoom level' }).getByRole('button', { name: new RegExp(`^${name}`) });
}

export async function flyTo(page, name) {
    await worldButton(page, name).click();
    await waitForIdle(page);
}

export async function goToLevel(page, name) {
    await levelButton(page, name).click();
    await waitForIdle(page);
}
