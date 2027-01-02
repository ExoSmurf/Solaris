/** @vitest-environment jsdom */
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CameraRig } from '../../src/scene/camera/cameraRig.ts';
import { createTargetHud } from '../../src/scene/hud/targetHud.ts';
import type { CelestialBody } from '../../src/scene/world/body.ts';

function setup() {
    document.body.innerHTML = `<p id="cameraStatus"></p>
        <div id="lockBrackets">
            <span class="bracket-label"></span>
            <span class="bracket-delta"></span>
            <span class="bracket-progress-fill"></span>
        </div>`;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 1000);
    camera.position.set(0, 0, 10);
    camera.lookAt(0, 0, 0);
    const body = {
        id: 'earth',
        radius: 1,
        isMoon: false,
        worldCenter: (target: THREE.Vector3) => target.set(0, 0, 0),
    } as unknown as CelestialBody;
    const cameraRig = {
        mode: 'follow',
        targetIndex: 0,
        phaseProgress: 1,
        refocusing: false,
        isFocused: () => false,
        skyIndex: 0,
    } as unknown as CameraRig;
    const hud = createTargetHud({ camera, cameraRig, scene, getBodies: () => [body], isWarping: () => false });
    return { hud };
}

beforeEach(() => {
    vi.stubGlobal('innerWidth', 1600);
    vi.stubGlobal('innerHeight', 900);
    document.documentElement.style.removeProperty('--target-half');
});

afterEach(() => {
    vi.unstubAllGlobals();
    document.documentElement.style.removeProperty('--target-half');
    document.body.innerHTML = '';
});

describe('targetHud', () => {
    it('updates --target-half when the viewport changes for the same planet', () => {
        const { hud } = setup();
        hud.update(1 / 60);
        const wide = document.documentElement.style.getPropertyValue('--target-half');
        vi.stubGlobal('innerWidth', 800);
        vi.stubGlobal('innerHeight', 450);
        hud.update(1 / 60);
        const narrow = document.documentElement.style.getPropertyValue('--target-half');
        expect(wide).not.toBe('');
        expect(narrow).not.toBe(wide);
        expect(parseFloat(narrow)).toBeLessThan(parseFloat(wide));
    });

    it('does not write --target-half again while its value does not change', () => {
        const { hud } = setup();
        const setProperty = vi.spyOn(document.documentElement.style, 'setProperty');
        hud.update(1 / 60);
        expect(setProperty).toHaveBeenCalledTimes(1);
        hud.update(1 / 60);
        expect(setProperty).toHaveBeenCalledTimes(1);
    });
});
