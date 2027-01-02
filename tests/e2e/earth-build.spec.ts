import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';

const WINDOWS = [
    { width: 1600, height: 900 },
    { width: 1280, height: 720 },
    { width: 1366, height: 768 },
];

const ROUNDING = 3;

async function biggestChange(page: Page, before: Buffer, after: Buffer) {
    return page.evaluate(async (pictures) => {
        const [first, second] = await Promise.all(pictures.map(async (picture) => {
            const image = new Image();
            image.src = `data:image/png;base64,${picture}`;
            await image.decode();
            const context = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
            context.drawImage(image, 0, 0);
            return context.getImageData(0, 0, image.width, image.height).data;
        }));
        return first.reduce((most, value, index) => Math.max(most, Math.abs(value - second[index])), 0);
    }, [before.toString('base64'), after.toString('base64')]);
}

async function frames(page: Page, count = 2) {
    await page.evaluate((times) => new Promise<void>((resolve) => {
        const step = (left: number) => (left === 0 ? resolve() : requestAnimationFrame(() => step(left - 1)));
        step(times);
    }), count);
}

async function holdBeforeEnd(page: Page) {
    const clip = await page.evaluate(() => {
        const piece = [...document.querySelectorAll<HTMLElement>('#entryScreen div')].find((div) => getComputedStyle(div).backgroundImage.includes('earth-pieces'));
        if (!piece?.parentElement) throw new Error('Earth pieces are not on the page');
        const planet = piece.parentElement;
        for (const animation of planet.getAnimations({ subtree: true })) {
            animation.pause();
            const effect = animation.effect as KeyframeEffect;
            const keyframes = effect.getKeyframes();
            const timing = effect.getTiming();
            const isFade = keyframes.length === 2 && keyframes.every((frame) => 'opacity' in frame);
            const end = (Number(timing.delay) || 0) + (Number(timing.duration) || 0);
            animation.currentTime = isFade ? 0 : end;
        }
        const box = planet.getBoundingClientRect();
        const side = box.width / 512;
        return { x: box.x + 118 * side, y: box.y + 105 * side, width: 289 * side, height: 293 * side };
    });
    await frames(page);
    return clip;
}

async function finish(page: Page) {
    await page.evaluate(() => {
        const piece = [...document.querySelectorAll<HTMLElement>('#entryScreen div')].find((div) => getComputedStyle(div).backgroundImage.includes('earth-pieces'));
        if (!piece?.parentElement) throw new Error('Earth pieces are not on the page');
        for (const animation of piece.parentElement.getAnimations({ subtree: true })) {
            animation.pause();
            const timing = animation.effect!.getTiming();
            animation.currentTime = (Number(timing.delay) || 0) + (Number(timing.duration) || 0);
        }
    });
    await frames(page);
}

async function openLoadedEntry(page: Page) {
    await page.route('https://images-api.nasa.gov/**', (route) => route.fulfill({ json: { collection: { items: [] } } }));
    await page.goto('/?test');
    await page.waitForFunction(() => document.querySelector<HTMLButtonElement>('#entryStart')?.disabled === false, null, { timeout: 120_000 });
    await page.waitForFunction(() => {
        const piece = [...document.querySelectorAll<HTMLElement>('#entryScreen div')].find((div) => getComputedStyle(div).backgroundImage.includes('earth-pieces'));
        return (piece?.parentElement?.getAnimations({ subtree: true }).length ?? 0) >= 28;
    }, null, { timeout: 10_000 });
    await frames(page);
}

for (const deviceScaleFactor of [1, 2]) {
    test.describe(`Earth on the entry screen at ${deviceScaleFactor}x`, () => {
        test.use({ deviceScaleFactor });

        test('nothing on the planet changes after the last piece lands', async ({ page }) => {
            test.setTimeout(180_000);
            await openLoadedEntry(page);
            for (const viewport of WINDOWS) {
                await page.setViewportSize(viewport);
                const clip = await holdBeforeEnd(page);
                const landed = await page.screenshot({ clip, timeout: 120_000 });
                await finish(page);
                const ended = await page.screenshot({ clip, timeout: 120_000 });
                expect(await biggestChange(page, landed, ended), `${viewport.width}x${viewport.height} at ${deviceScaleFactor}x`).toBeLessThanOrEqual(ROUNDING);
            }
        });
    });
}
