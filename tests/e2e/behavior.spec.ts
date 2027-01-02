import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { boxOf, openApp, waitForIdle, waitForWarpDone, worldNames, worldButton, otherSystemButton, levelButton, flyTo, goToLevel, waitForOverlayGone } from './helpers.ts';

const planetPanel = (page: Page) => page.locator('section:has(ol[data-columns])');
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

test('clicking a planet in the dock flies to it and shows its name', async ({ page }) => {
    await flyTo(page, 'Venus');
    expect(await page.evaluate(() => window.__solar.planet)).toBe(1);
    await expect(page.getByRole('heading', { name: 'Venus' })).toBeVisible();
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
    const visited: number[] = [];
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
    await expect(planetPanel(page)).toBeHidden();

    await goToLevel(page, 'Renders');
    expect(await page.evaluate(() => window.__solar.cameraMode)).toBe('focused');
    await expect(planetPanel(page)).toBeVisible();
    await expect(levelButton(page, 'Renders')).toHaveAttribute('aria-current', 'step');

    await goToLevel(page, 'Planet');
    expect(await page.evaluate(() => window.__solar.cameraMode)).toBe('follow');
    await expect(planetPanel(page)).toBeHidden();
    expect(await page.evaluate(() => window.__solar.fov)).toBeCloseTo(45);
});

test('camera status: searching -> locking in -> zooming -> fades out, nothing while zooming out', async ({ page }) => {
    await page.evaluate(() => {
        const element = document.getElementById('cameraStatus')!;
        window.__statusLog = [];
        const record = () => window.__statusLog.push(`${element.dataset.state}|${element.textContent}`);
        new MutationObserver(record).observe(element, { attributes: true, childList: true, characterData: true, subtree: true });
    });

    await flyTo(page, 'Earth');
    await goToLevel(page, 'Renders');
    await expect(page.locator('#cameraStatus')).toHaveAttribute('data-state', 'fading');

    const log = await page.evaluate(() => window.__statusLog);
    const firstIndex = (pattern: RegExp) => log.findIndex((entry) => pattern.test(entry));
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
        const element = document.getElementById('lockBrackets')!;
        const label = element.querySelector('.bracket-label')!;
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

    const closingSizes = log.flatMap(({ state, size }) => (state === 'closing' && size !== null ? [size] : []));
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
    await expect(page.getByRole('region', { name: 'Saturn' }).first()).toContainText('No renders yet');
    expect(await page.evaluate(() => window.__solar.fov)).toBeLessThan(45);
});

test('System level flies back to the orbit around the sun and locks renders', async ({ page }) => {
    await flyTo(page, 'Saturn');
    await goToLevel(page, 'System');
    expect(await page.evaluate(() => window.__solar.cameraMode)).toBe('overview');
    expect(await page.evaluate(() => window.__solar.planet)).toBe(0);
    await expect(levelButton(page, 'Renders')).toBeDisabled();
});

test('Gallery shows every render, opens one and Escape closes the gallery', async ({ page }) => {
    await page.getByRole('button', { name: 'Gallery' }).click();
    const gallery = page.locator('#galleryDialog');
    await expect(gallery).toBeVisible();
    await expect(gallery.getByRole('button', { name: /^Open/ })).toHaveCount(16);
    await page.keyboard.press('Escape');
    await expect(gallery).toBeHidden();
});

test('Fly there leaves the gallery and flies to a planet of the other system', async ({ page }) => {
    await page.getByRole('button', { name: 'Gallery' }).click();
    await page.getByRole('region', { name: 'Pyrox' }).getByRole('button', { name: 'Fly there' }).click();
    await expect(page.locator('#galleryDialog')).toBeHidden();
    await expect.poll(() => page.evaluate(() => window.__solar.cameraMode === 'follow' && window.__solar.system), { timeout: 60_000 }).toBe(2);
    await expect(page.getByRole('heading', { name: 'Pyrox' })).toBeVisible();
});

test('the chosen render has its spot on the planet, joined with the panel', async ({ page }) => {
    await flyTo(page, 'Earth');
    await goToLevel(page, 'Renders');
    for (const number of [1, 6]) {
        await page.getByRole('button', { name: `Render ${number}`, exact: true }).click();
        const spot = page.getByRole('button', { name: `Go to render ${number}`, exact: true });
        await expect(spot).toHaveCSS('visibility', 'visible');
        await expect(page.locator('#renderWire')).toHaveAttribute('d', /^M[\d.]+ [\d.]+H/);
        const { x } = await boxOf(spot);
        expect(x).toBeLessThan((await boxOf(planetPanel(page))).x);
    }
});

for (const [count, columns, part] of [[1, 1, 5], [9, 2, 5], [20, 2, 8]]) {
    test(`core sample with ${count} renders keeps the size of its layers`, async ({ page }) => {
        await page.route('**/src/config/info.ts*', async (route) => {
            const response = await route.fetch();
            const names = ['salt-flat-canyon-ridge', 'salt-flat-buttes', 'mesa-island', 'mesa-cliffs-grove', 'mesa-lakeshore-baobabs', 'river-cliffs-sandbanks', 'mountain-range-beach', 'tropical-archipelago', 'snowy-canyon', 'lava-lake-crater'];
            const images = Array.from({ length: count }, (_, i) => names[i % names.length]);
            const body = (await response.text()).replace(/(pluto: \{[\s\S]*?images: )\[[^\]]*\]/, `$1${JSON.stringify(images)}`);
            await route.fulfill({ response, body });
        });
        await openApp(page);
        await waitForOverlayGone(page);
        await flyTo(page, 'Pluto');
        await goToLevel(page, 'Renders');
        const { height, layers } = await page.locator('ol[data-columns]').evaluate((core) => ({
            height: core.clientHeight,
            layers: [...core.querySelectorAll('li')].map((layer) => [layer.offsetLeft, layer.offsetHeight]),
        }));
        expect(layers).toHaveLength(count);
        expect(new Set(layers.map(([left]) => left)).size).toBe(columns);
        for (const [, layerHeight] of layers) expect(Math.abs(layerHeight - height / part)).toBeLessThan(3);
    });
}

test('changing the system hides the frame around the planet', async ({ page }) => {
    await flyTo(page, 'Venus');
    await expect(page.locator('#lockBrackets')).toHaveAttribute('data-state', 'selected');
    await otherSystemButton(page).click();
    await expect(page.locator('#lockBrackets')).toHaveAttribute('data-state', 'hidden', { timeout: 3000 });
    expect(await page.evaluate(() => window.__solar.warping)).toBe(true);
});

test('the right button never opens the browser menu and zooms also on the name and the spots', async ({ page }) => {
    await page.evaluate(() => {
        window.openedMenus = 0;
        window.addEventListener('contextmenu', (event) => { if (!event.defaultPrevented) window.openedMenus++; });
    });
    await page.getByRole('button', { name: 'Gallery' }).click({ button: 'right' });
    await flyTo(page, 'Venus');
    await page.getByRole('heading', { name: 'Venus' }).click({ button: 'right' });
    await waitForIdle(page);
    expect(await page.evaluate(() => window.__solar.cameraMode)).toBe('focused');
    const spot = page.locator('#renderSpots button[style*="visible"]').first();
    await expect(spot).toBeVisible();
    await spot.dispatchEvent('contextmenu', { bubbles: true, cancelable: true });
    await waitForIdle(page);
    expect(await page.evaluate(() => window.__solar.cameraMode)).toBe('follow');
    expect(await page.evaluate(() => window.openedMenus)).toBe(0);
});

test('the full story of a planet without renders scrolls inside its panel', async ({ page }) => {
    await flyTo(page, 'Saturn');
    await goToLevel(page, 'Renders');
    await page.getByRole('button', { name: 'Read more' }).click();
    const story = await boxOf(page.getByRole('region', { name: 'Story of Saturn' }));
    const panel = await boxOf(page.getByRole('region', { name: 'Saturn', exact: true }));
    expect(story.height).toBeGreaterThan(60);
    expect(story.y + story.height).toBeLessThanOrEqual(panel.y + panel.height);
    expect(panel.y + panel.height).toBeLessThan(page.viewportSize()!.height);
});

test('spots stay on the planet while the system keeps moving', async ({ page }) => {
    await flyTo(page, 'Venus');
    await goToLevel(page, 'Renders');
    await page.waitForTimeout(3000);
    const { spots, orbit } = await page.evaluate(async () => {
        const spot = document.querySelector('#renderSpots [aria-current]')!;
        const spots: number[][] = [];
        const orbit = new Set();
        for (let i = 0; i < 25; i++) {
            await new Promise(requestAnimationFrame);
            const { x, y } = spot.getBoundingClientRect();
            spots.push([x, y]);
            let rotations = '';
            window.__solar.scene.traverse(({ rotation }) => { rotations += rotation.y; });
            orbit.add(rotations);
        }
        return { spots, orbit: orbit.size };
    });
    for (const axis of [0, 1]) {
        const values = spots.map((spot) => spot[axis]);
        expect(Math.max(...values) - Math.min(...values)).toBeLessThan(3);
    }
    expect(orbit).toBeGreaterThan(5);
});

test('dragging with the left button turns the planet, choosing its render turns it back', async ({ page }) => {
    await flyTo(page, 'Venus');
    await goToLevel(page, 'Renders');
    await page.waitForTimeout(2000);
    const spot = page.locator('#renderSpots [aria-current]');
    const place = () => spot.evaluate((element) => element.getBoundingClientRect().x);
    const before = await place();
    const { width, height } = page.viewportSize()!;
    await page.mouse.move(width * 0.3, height * 0.6);
    await page.mouse.down();
    await page.mouse.move(width * 0.25, height * 0.6, { steps: 5 });
    await page.mouse.up();
    await expect.poll(place).toBeLessThan(before - 25);
    expect(await page.evaluate(() => window.__solar.cameraMode)).toBe('focused');
    await page.getByRole('button', { name: 'Render 1', exact: true }).click();
    await expect.poll(async () => Math.abs(await place() - before)).toBeLessThan(4);
});

test('a render in the strip stays out while the cursor is at its right edge, and can be clicked there', async ({ page }) => {
    await flyTo(page, 'Earth');
    await goToLevel(page, 'Renders');
    const layer = page.getByRole('button', { name: 'Render 4', exact: true });
    await page.getByRole('region', { name: 'Earth' }).evaluate((panel) => Promise.all(panel.getAnimations().map(({ finished }) => finished)));
    const { x, y, width, height } = await boxOf(layer);
    await page.mouse.move(x + width - 2, y + height / 2);
    await expect.poll(async () => (await boxOf(layer)).x).toBeLessThan(x - 3);
    const places = await layer.evaluate(async (element) => {
        const xs: number[] = [];
        for (let i = 0; i < 40; i++) {
            xs.push(element.getBoundingClientRect().x);
            await new Promise(requestAnimationFrame);
        }
        return xs.slice(20);
    });
    expect(Math.max(...places) - Math.min(...places)).toBeLessThan(0.1);
    await page.mouse.down();
    await page.mouse.up();
    await expect(layer).toHaveAttribute('aria-current', 'true');
});

test('other planets cannot be picked by accident at the renders level', async ({ page }) => {
    await flyTo(page, 'Saturn');
    await goToLevel(page, 'Renders');
    const { width, height } = page.viewportSize()!;
    for (let x = 0.15; x < 0.6; x += 0.05) {
        for (let y = 0.2; y < 0.8; y += 0.1) {
            await page.mouse.move(width * x, height * y);
            expect(await page.locator('#container3D canvas').evaluate((canvas) => canvas.style.cursor)).not.toBe('crosshair');
        }
    }
});

test('Commission goes through its steps and Escape closes it', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.getByRole('button', { name: 'Gallery' }).click();
    await page.getByRole('button', { name: 'Open Earth, render 3 of 8' }).click();
    await page.locator('#galleryViewer').getByRole('button', { name: 'I want one like this' }).click();
    await expect(page.locator('#commissionDialog')).toBeHidden();
    await page.locator('#galleryViewer').getByRole('button', { name: 'Commission (1)' }).click();
    const dialog = page.locator('#commissionDialog');
    await expect(dialog).toContainText('Earth, render 3 of 8');
    await dialog.getByRole('button', { name: 'Copy and continue' }).click();
    await expect(dialog).toContainText('Your brief is copied');
    const brief = await page.evaluate(() => navigator.clipboard.readText());
    const plainBrief = brief.replace(new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g'), '');
    expect(plainBrief).toContain('```ansi');
    expect(plainBrief).toContain('REFERENCES');
    expect(plainBrief).toMatch(/Like\s+Earth, render 3 of 8/);
    const blockEnd = brief.indexOf('```', 3);
    const referenceLink = brief.indexOf('**References:** [Earth 3/8](http');
    expect(referenceLink).toBeGreaterThan(blockEnd);
    expect(brief.slice(referenceLink)).toMatch(/^\*\*References:\*\* \[Earth 3\/8\]\(http\S+\/earth\/\S+\)/);
    expect(brief.slice(referenceLink)).toMatch(/\*\*Purpose \(server, map, video\):\*\*[\s\S]*\*\*Size in blocks:\*\*[\s\S]*\*\*Terrain and biomes:\*\*[\s\S]*\*\*Minecraft version:\*\*[\s\S]*\*\*Deadline and budget:\*\*/);
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect(dialog.getByRole('heading', { name: 'What happens next' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(page.locator('#galleryViewer')).toBeVisible();
});

test('graphics switch to low and keep the canvas', async ({ page }) => {
    await page.getByRole('button', { name: 'Graphics: high' }).click();
    await expect(page.getByRole('button', { name: 'Graphics: low' })).toBeVisible();
    await expect(page.locator('#container3D canvas')).toBeVisible();
});

test('Enter goes closer and Escape goes back one level at a time', async ({ page }) => {
    await page.evaluate(() => (document.activeElement as HTMLElement).blur());
    await flyTo(page, 'Venus');
    await page.evaluate(() => (document.activeElement as HTMLElement).blur());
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

test('Stars shows the reviews in the sky, Escape goes back to the system', async ({ page }) => {
    await openApp(page);
    await goToLevel(page, 'Stars');
    const sky = page.getByRole('region', { name: 'Selected reviews' });
    await expect(sky.getByRole('button', { name: /^Review by/ })).toHaveCount(7);
    const quote = sky.locator('blockquote');
    const first = await quote.textContent();
    await page.keyboard.press('ArrowRight');
    await expect(quote).not.toHaveText(first!);
    await page.getByRole('navigation', { name: 'Review topics' }).getByRole('button', { name: /^Speed/ }).click();
    await expect(sky.getByRole('button', { name: /^Review by/ })).toHaveCount(6);
    await waitForIdle(page);
    await expect(worldButton(page, 'Earth')).not.toBeInViewport();
    await page.keyboard.press('Escape');
    await waitForIdle(page);
    await expect(sky).toHaveCount(0);
    await flyTo(page, 'Earth');
    expect(await page.evaluate(() => window.__solar.cameraMode)).toBe('follow');
});

test('a link leads to a planet of the other system, and dialogs keep their own address', async ({ page }) => {
    await page.goto('about:blank');
    await page.goto('/pyrox?test');
    await page.waitForFunction(() => window.__solar?.loaded);
    await page.locator('#entryStart').click();
    await page.waitForFunction(() => window.__solar.system === 2 && window.__solar.planet === 1 && window.__solar.transitionComplete, null, { timeout: 60_000 });
    await expect(page).toHaveURL(/\/pyrox\?test$/);

    await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Gallery' }).click();
    await expect(page).toHaveURL(/\/gallery\?test$/);
    await page.goBack();
    await expect(page.locator('#galleryDialog')).toBeHidden();
    await expect(page).toHaveURL(/\/pyrox\?test$/);
    await page.goForward();
    await expect(page.locator('#galleryDialog')).toBeVisible();
});

test('Back from a planet and from the reviews leads to the system, and not out of the page', async ({ page }) => {
    const mode = () => page.evaluate(() => window.__solar.cameraMode);
    await flyTo(page, 'Earth');
    await flyTo(page, 'Venus');
    await page.goBack();
    await expect.poll(mode, { timeout: 60_000 }).toBe('overview');
    await waitForIdle(page);
    await expect(page).toHaveURL(/\/\?test$/);
    await page.goForward();
    await expect.poll(() => page.evaluate(() => window.__solar.planet), { timeout: 60_000 }).toBe(1);
    await waitForIdle(page);
    await page.keyboard.press('Escape');
    await expect.poll(mode, { timeout: 60_000 }).toBe('overview');
    await goToLevel(page, 'Stars');
    await expect(page).toHaveURL(/\/reviews\?test$/);
    await page.goBack();
    await expect.poll(mode, { timeout: 60_000 }).toBe('overview');
    await expect(page).toHaveURL(/\/\?test$/);
});

test('the page for a wrong address leads back to the system and to a commission', async ({ page }) => {
    const urls: string[] = [];
    page.on('request', (request) => urls.push(request.url()));
    await page.goto('/404.html');
    await expect(page.locator('#planet > div')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Back to Solaris' })).toHaveAttribute('href', '/');
    await expect(page.getByRole('link', { name: 'Commission a world' })).toHaveAttribute('href', '/commission');
    expect(urls.filter((url) => /three|\/scene\/|\.gltf/.test(url))).toEqual([]);
    await page.getByRole('link', { name: 'Commission a world' }).click({ trial: true });
    await page.getByRole('link', { name: 'Back to Solaris' }).click({ timeout: 10_000 });
    await expect(page).toHaveURL(/\/$/);
});
