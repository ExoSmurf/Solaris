import { expect, test } from '@playwright/test';

test.use({ javaScriptEnabled: false });

for (const [address, styles] of [['/', 'main'], ['/mobile.html', 'mobile']]) {
    test(`${address} scrolls without JavaScript`, async ({ page }) => {
        await page.route(address, async (route) => {
            const response = await route.fetch();
            const html = await response.text();
            await route.fulfill({ response, body: html.replace('</head>', `<link rel="stylesheet" href="/src/styles/${styles}.css"></head>`) });
        });
        await page.goto(address);
        const title = page.getByRole('heading', { name: 'SOLARIS' });
        await expect(title).toHaveCSS('font-family', /Minecraft/);
        const top = (await title.boundingBox())!.y;
        await page.mouse.move(200, 300);
        await page.mouse.wheel(0, 200);
        await expect.poll(async () => (await title.boundingBox())!.y).toBeLessThan(top - 50);
    });
}
