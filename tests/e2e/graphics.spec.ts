import { test, expect } from '@playwright/test';
import { render } from '../../src/config/settings.ts';
import { isSoftwareRendererName } from '../../src/scene/softwareRenderer.ts';
import { openApp, waitForIdle } from './helpers.ts';

test('graphics start low without a graphics card and switch both ways', async ({ page }) => {
    await openApp(page);
    const rendererName = await page.evaluate(() => {
        const gl = window.__solar.renderer.getContext();
        const info = gl.getExtension('WEBGL_debug_renderer_info');
        return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) as string | null : null;
    });
    const isSoftware = isSoftwareRendererName(rendererName);
    const high = page.getByRole('button', { name: 'Graphics: high' });
    const low = page.getByRole('button', { name: 'Graphics: low' });
    if (isSoftware) await expect(low).toBeVisible();
    else await expect(high).toBeVisible();

    if (isSoftware) await low.click();
    await expect(high).toBeVisible();
    const highSize = await page.evaluate((maxPixelRatio) => {
        const canvas = window.__solar.renderer.domElement;
        return { width: canvas.width, cssWidth: canvas.clientWidth, pixelRatio: Math.min(window.devicePixelRatio, maxPixelRatio) };
    }, render.maxPixelRatio);
    expect(highSize.width).toBe(Math.floor(highSize.cssWidth * highSize.pixelRatio));

    const lowScale = isSoftware ? render.lowQuality.software : render.lowQuality.hardware;
    const expectedLowWidth = Math.floor(highSize.cssWidth * highSize.pixelRatio * lowScale);
    await high.click();
    await expect(low).toBeVisible();
    await expect(page.locator('#container3D canvas')).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.__solar.renderer.domElement.width)).toBe(expectedLowWidth);

    await low.click();
    await expect(high).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.__solar.renderer.domElement.width)).toBe(highSize.width);
    await waitForIdle(page);
});
