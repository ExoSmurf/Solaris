// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createGround } from '../../src/scene/kitchen/ground.ts';
import { createKitchenCamera } from '../../src/scene/kitchen/kitchenCamera.ts';

describe('camera of the kitchen', () => {
    it('does not turn when the mouse is connected, so the flight ends where it was going', () => {
        const view = createKitchenCamera(createGround());
        const before = view.camera.quaternion.clone();
        const detach = view.attach(document.createElement('div'), () => {});
        expect(view.camera.quaternion.angleTo(before)).toBeLessThan(1e-6);
        detach();
    });
});
