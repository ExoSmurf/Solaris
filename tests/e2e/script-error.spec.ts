import { expect, test } from '@playwright/test';
import { discord } from '../../src/config/commission.ts';

const pages = [
    ['/', /\/src\/main\.ts$|\/assets\/.*\.js$/],
    ['/mobile.html', /\/src\/mobile\.tsx$|\/assets\/.*\.js$/],
] as const;

for (const [address, entry] of pages) {
    test(`${address} explains when its script does not load`, async ({ page }) => {
        await page.route('**/*', (route) => {
            const request = route.request();
            const path = new URL(request.url()).pathname;
            if (request.resourceType() === 'script' && entry.test(path)) return route.abort();
            return route.continue();
        });
        await page.goto(address);
        await expect(page.getByText('Solaris did not load')).toBeVisible();
        await expect(page.getByRole('link', { name: 'Reload the page' })).toBeVisible();
        await expect(page.getByRole('link', { name: 'Ask for help on Discord' })).toHaveAttribute('href', discord.server);
    });
}

test('the message waits for the script to fail, not for a timer', async ({ page }) => {
    let fail: () => void = () => {};
    const hold = new Promise<void>((resolve) => { fail = resolve; });
    await page.route('**/*', async (route) => {
        const request = route.request();
        const path = new URL(request.url()).pathname;
        if (request.resourceType() === 'script' && /\/src\/main\.ts$|\/assets\/.*\.js$/.test(path)) {
            await hold;
            return route.abort();
        }
        return route.continue();
    });
    await page.goto('/', { waitUntil: 'commit' });
    await expect(page.locator('#entryScreen')).toBeVisible();
    await page.waitForTimeout(1000);
    await expect(page.locator('#scriptError')).toBeHidden();
    fail();
    await expect(page.getByText('Solaris did not load')).toBeVisible();
});
