import { test, expect } from '@playwright/test';
import type { SolarScene } from '../../src/scene/createSolarScene.ts';
import { openApp } from './helpers.ts';

test('the scene can be created, disposed and created again', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await openApp(page);
    const result = await page.evaluate(async () => {
        const { createSolarScene } = await import('/src/scene/createSolarScene.ts' as string) as typeof import('../../src/scene/createSolarScene.ts');
        const container = document.createElement('div');
        document.body.append(container);
        const loaded = (scene: SolarScene) => new Promise<void>((resolve) => {
            const check = () => scene.getSnapshot().isLoaded && resolve();
            scene.subscribe(check);
            check();
        });

        const interrupted = createSolarScene(container);
        const interruptedCanvas = container.children.length;
        await interrupted.dispose();
        const afterEarlyDispose = container.children.length;

        const first = createSolarScene(container);
        await loaded(first);
        await first.dispose();
        const { geometries, textures } = first.debug.renderer.info.memory;
        const afterDispose = container.children.length;

        const second = createSolarScene(container);
        await loaded(second);
        second.enter();
        const { mode, targetIndex } = second.getSnapshot();
        await second.dispose();
        return { interruptedCanvas, afterEarlyDispose, wasLoaded: interrupted.getSnapshot().isLoaded, geometries, textures, afterDispose, mode, targetIndex };
    });
    expect(result).toMatchObject({ interruptedCanvas: 1, afterEarlyDispose: 0, wasLoaded: false, afterDispose: 0, mode: 'travel', targetIndex: 0 });
    expect(result.geometries).toBe(0);
    expect(result.textures).toBeLessThanOrEqual(2);
    expect(errors).toEqual([]);
});
