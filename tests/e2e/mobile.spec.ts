import { devices, test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { boxOf } from './helpers.ts';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

const WIDTHS = [320, 360, 390, 430];

/**
 * Collects the addresses of everything the page downloads.
 */
function recordRequests(page: Page) {
    const urls: string[] = [];
    page.on('request', (request) => urls.push(new URL(request.url()).pathname));
    return urls;
}

async function openPage(page: Page) {
    await page.goto('/mobile.html');
    await expect(page.getByRole('heading', { name: 'SOLARIS' })).toBeVisible();
}

const isHighRes = (url: string) => url.endsWith('-hd.webp');

const smallTargets = (page: Page) => page.evaluate(() => [...document.querySelectorAll('button, a, summary, textarea')]
    .filter((element) => element.checkVisibility())
    .map((element) => ({ name: element.textContent || element.ariaLabel, ...element.getBoundingClientRect().toJSON() }))
    .filter(({ width, height }) => width < 44 || height < 44)
    .map(({ name, width, height }) => `${name} ${width}x${height}`));

const smallText = (page: Page) => page.evaluate(() => [...document.querySelectorAll('body *')]
    .filter((element) => element.checkVisibility() && [...element.childNodes].some((node) => node.nodeType === 3 && node.textContent?.trim()))
    .filter((element) => parseFloat(getComputedStyle(element).fontSize) < (element.matches('textarea') ? 16 : 12))
    .map((element) => element.textContent));

/** Buttons of the open window that stick out of the screen. */
const cutOff = (page: Page) => page.evaluate(() => [...document.querySelectorAll('dialog[open] button')]
    .filter((element) => element.checkVisibility())
    .filter((element) => element.getBoundingClientRect().left < 0 || element.getBoundingClientRect().right > window.innerWidth)
    .map((element) => element.textContent));

/**
 * Waits until windows finish opening: they grow from 97%, so earlier measurements are too small.
 */
const animationsEnd = (page: Page) => page.evaluate(() => Promise.allSettled(document.getAnimations()
    .filter(({ effect }) => (effect as KeyframeEffect).target?.matches('dialog'))
    .map(({ finished }) => finished)));

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('the phone never downloads the 3D scene, and high resolution only for the open render', async ({ page }) => {
    const urls = recordRequests(page);
    await openPage(page);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForLoadState('networkidle');
    expect(urls.filter((url) => /three|\/scene\/|\.gltf|\.bin/.test(url))).toEqual([]);
    expect(urls.filter(isHighRes)).toEqual([]);
    await page.getByRole('button', { name: 'Open Venus, render 1 of 5' }).click();
    await expect(page.getByAltText('Venus, render 1 of 5')).toHaveAttribute('src', /salt-flat-canyon-ridge-hd\.webp$/);
    await page.waitForLoadState('networkidle');
    expect([...new Set(urls.filter(isHighRes))]).toEqual(['/renders/venus/salt-flat-canyon-ridge-hd.webp']);
});

for (const width of WIDTHS) {
    test(`page, viewer and commission fit in ${width} px and are easy to touch`, async ({ page }) => {
        await page.setViewportSize({ width, height: 740 });
        await openPage(page);
        const check = async () => {
            await animationsEnd(page);
            expect(await overflow(page)).toBe(0);
            expect(await smallTargets(page)).toEqual([]);
            expect(await smallText(page)).toEqual([]);
            expect(await cutOff(page)).toEqual([]);
        };
        await check();
        await page.getByRole('button', { name: 'Open Earth, render 3 of 8' }).click();
        await check();
        await page.getByRole('button', { name: 'I want one like this' }).click();
        await check();
        await page.locator('#phoneViewer').getByRole('button', { name: 'Commission (1)' }).click();
        await expect(page.locator('#commissionDialog')).toContainText('Earth, render 3 of 8');
        await check();
        for (const next of ['Copy and continue', 'Next']) {
            await page.getByRole('button', { name: next, exact: true }).click();
            await check();
        }
        const dialog = page.locator('#commissionDialog');
        expect(await dialog.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);
    });
}

test('Back, X and Escape close only the top window', async ({ page }) => {
    await openPage(page);
    const viewer = page.locator('#phoneViewer');
    const commission = page.locator('#commissionDialog');
    const closeCommission = [
        () => page.goBack(),
        () => commission.getByRole('button', { name: 'Close' }).click(),
        () => page.keyboard.press('Escape'),
    ];
    await page.getByRole('button', { name: 'Open Earth, render 1 of 8' }).click();
    await viewer.getByRole('button', { name: 'I want one like this' }).click();
    for (const close of closeCommission) {
        await viewer.getByRole('button', { name: 'Commission (1)' }).click();
        await expect(commission).toBeVisible();
        await close();
        await expect(commission).toBeHidden();
        await expect(viewer).toBeVisible();
    }
    await page.goBack();
    await expect(viewer).toBeHidden();
    await expect(page).toHaveURL(/mobile\.html$/);
    expect(await page.evaluate(() => history.state)).toEqual({ dialogDepth: 0 });
});

test('a swipe changes the render and two fingers zoom it', async ({ page, context }) => {
    await openPage(page);
    await page.getByRole('button', { name: 'Open Earth, render 3 of 8' }).click();
    const viewer = page.locator('#phoneViewer');
    await animationsEnd(page);
    const client = await context.newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...xs: number[]) => client.send('Input.dispatchTouchEvent', { type, touchPoints: xs.map((x, id) => ({ x, y: 370, id })) });

    await touch('touchStart', 300);
    for (let x = 280; x >= 100; x -= 20) await touch('touchMove', x);
    await touch('touchEnd');
    await expect(viewer).toContainText('4 / 8');

    const image = viewer.getByAltText('Earth, render 4 of 8');
    const { width } = await boxOf(image);
    await touch('touchStart', 170, 220);
    for (let step = 1; step <= 30; step++) await touch('touchMove', 170 - step, 220 + step);
    await touch('touchEnd');
    await expect.poll(async () => (await boxOf(image)).width).toBeGreaterThan(width * 1.8);
    await expect(viewer).toContainText('4 / 8');
});

test('a zoomed render grows out of its frame and covers the whole screen', async ({ page }) => {
    await openPage(page);
    await page.getByRole('button', { name: 'Open Earth, render 3 of 8' }).click();
    await animationsEnd(page);
    const viewer = page.locator('#phoneViewer');
    const image = page.getByAltText('Earth, render 3 of 8');
    const { height } = page.viewportSize()!;
    expect((await boxOf(image)).height).toBeLessThan(height / 2);
    for (let press = 0; press < 5; press++) await viewer.getByRole('button', { name: 'Zoom in' }).click();
    await expect.poll(async () => (await boxOf(image)).y).toBeLessThanOrEqual(0);
    const zoomed = await boxOf(image);
    expect(zoomed.y).toBeLessThanOrEqual(0);
    expect(zoomed.y + zoomed.height).toBeGreaterThanOrEqual(height - 1);
    await expect(viewer.getByRole('button', { name: 'Next render' })).toBeHidden();
    for (let press = 0; press < 5; press++) await viewer.getByRole('button', { name: 'Zoom out' }).click();
    await expect(viewer.getByRole('button', { name: 'Next render' })).toBeVisible();
});

test('everything fits in landscape', async ({ page }) => {
    await page.setViewportSize({ width: 740, height: 360 });
    await openPage(page);
    expect(await overflow(page)).toBe(0);
    await page.getByRole('button', { name: 'Open Earth, render 3 of 8' }).click();
    const image = await boxOf(page.getByAltText('Earth, render 3 of 8'));
    for (const name of ['Zoom in', 'Previous render', 'Next render', 'I want one like this']) {
        const box = await boxOf(page.locator('#phoneViewer').getByRole('button', { name }));
        expect(box.x).toBeGreaterThanOrEqual(image.x + image.width - 1);
        expect(box.y + box.height).toBeLessThanOrEqual(360);
    }
});

test('links lead to a world and to the brief', async ({ page }) => {
    await page.goto('/mobile.html#pyrox');
    await expect(page.getByRole('heading', { name: 'Pyrox' })).toBeInViewport();
    await page.goto('about:blank');
    await page.goto('/mobile.html#commission');
    await expect(page.getByRole('heading', { name: 'What do you need?' })).toBeVisible();
    await page.goBack();
    await expect(page.locator('#commissionDialog')).toBeHidden();
    await expect(page.getByRole('heading', { name: 'SOLARIS' })).toBeInViewport();
});

test('a phone that opens the address of a planet lands on that planet', async ({ browser }) => {
    const { userAgent, viewport } = devices['iPhone 13'];
    const context = await browser.newContext({ userAgent, viewport, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    await page.goto('/pyrox');
    await expect(page).toHaveURL(/\/mobile\.html#pyrox$/);
    await expect(page.getByRole('heading', { name: 'Pyrox' })).toBeInViewport();
    await page.goto('/');
    await expect(page).toHaveURL(/\/mobile\.html$/);
    await context.close();
});
