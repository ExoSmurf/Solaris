import { test, expect } from '@playwright/test';
import { openApp } from './helpers.ts';

test('the spacecraft model is downloaded once for the systems, the city and the courier', async ({ page, context }) => {
    const client = await context.newCDPSession(page);
    await client.send('Network.enable');
    await client.send('Network.setCacheDisabled', { cacheDisabled: true });
    const requests: string[] = [];
    client.on('Network.requestWillBeSent', (event) => {
        const pathname = new URL(event.request.url).pathname;
        if (pathname === '/models/spacecraft.gltf') requests.push(pathname);
    });

    await openApp(page);
    await page.waitForFunction(() => window.__solar?.hasCity && window.__solar?.hasCourier, null, { timeout: 120_000 });
    expect(requests).toEqual(['/models/spacecraft.gltf']);
});

test('a failed spacecraft download can be tried again', async ({ page }) => {
    let attempts = 0;
    await page.route('**/models/spacecraft.gltf', (route) => {
        attempts += 1;
        return attempts === 1 ? route.abort() : route.continue();
    });
    await page.goto('/mobile.html');
    const result = await page.evaluate(async () => {
        const { loadSpacecraft } = await import('/src/scene/world/solarSystem.ts' as string) as typeof import('../../src/scene/world/solarSystem.ts');
        let firstError = '';
        try {
            await loadSpacecraft();
        } catch (error) {
            firstError = String(error);
        }
        const first = await loadSpacecraft();
        const second = await loadSpacecraft();
        return { firstError, isSame: first === second, canRead: typeof first.read === 'function' };
    });
    expect(result.firstError).not.toBe('');
    expect(result.isSame).toBe(true);
    expect(result.canRead).toBe(true);
    expect(attempts).toBe(2);
});
