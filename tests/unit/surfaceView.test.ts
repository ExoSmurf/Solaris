import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bodyInfo } from '../../src/config/info.ts';
import { renderPlaces } from '../../src/config/renders.ts';
import type { CameraMode } from '../../src/scene/camera/cameraRig.ts';
import { CelestialBody } from '../../src/scene/world/body.ts';
import { createSurfaceView, placeDirection, turnTowards } from '../../src/scene/world/surfaceView.ts';

beforeEach(() => {
    vi.stubGlobal('window', { matchMedia: () => ({ matches: false }), innerWidth: 1600, innerHeight: 900 });
    vi.stubGlobal('document', { getElementById: () => null, querySelector: () => null });
});

afterEach(() => vi.unstubAllGlobals());

function setup() {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 16 / 9, 1, 1000);
    camera.position.set(20, 20, 20);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    const body = new CelestialBody({ id: 'venus', model: '', spin: 0.01, position: { x: 3 }, orbit: { speed: 0.01 } }, mesh);
    body.pivot!.rotation.y = 1;
    scene.add(body.object);
    scene.updateMatrixWorld(true);
    camera.lookAt(body.worldCenter(new THREE.Vector3()));
    const companion = new THREE.Object3D();
    body.pivot!.add(companion);
    body.companions.push(companion);
    const cameraRig = { mode: 'follow' as CameraMode, targetIndex: 0 };
    const view = createSurfaceView({ camera, cameraRig, scene, getBodies: () => [body] });

    function run(mode: CameraMode, seconds: number) {
        cameraRig.mode = mode;
        for (let i = 0; i < seconds * 60; i++) {
            view.release();
            body.update(1);
            view.update(1 / 60);
        }
    }

    /** Where the place of a render points, as seen by the camera: z is towards the viewer. */
    function seen(index: number) {
        scene.updateMatrixWorld(true);
        const direction = placeDirection(renderPlaces[bodyInfo.venus.images![index]]).transformDirection(mesh.matrixWorld);
        return direction.applyQuaternion(camera.quaternion.clone().invert());
    }
    return { view, run, seen, mesh, companion };
}

describe('placeDirection', () => {
    it('points up at the north pole and forward at 0, 0', () => {
        expect(placeDirection({ lat: 90, lon: 0 }).y).toBeCloseTo(1);
        expect(placeDirection({ lat: 0, lon: 0 }).z).toBeCloseTo(1);
        expect(placeDirection({ lat: 0, lon: 90 }).x).toBeCloseTo(1);
    });
});

describe('turnTowards', () => {
    it('brings every place to the front', () => {
        for (const place of Object.values(renderPlaces)) {
            const direction = placeDirection(place);
            expect(direction.clone().applyQuaternion(turnTowards(direction)).z).toBeGreaterThan(0.5);
        }
    });
});

describe('createSurfaceView', () => {
    it('turns the planet to the chosen render, also when the planet is on its orbit', () => {
        const { view, run, seen } = setup();
        for (const index of [0, 3]) {
            view.showRender(index);
            run('focused', 2);
            expect(seen(index).z, `render ${index}`).toBeGreaterThan(0.5);
        }
    });

    it('can be turned by hand and stays so until a render is chosen', () => {
        const { view, run, seen } = setup();
        run('focused', 2);
        const before = seen(0);
        view.rotate(0.5, 0);
        run('focused', 2);
        const after = seen(0);
        expect(after.x).toBeGreaterThan(before.x + 0.2);
        expect(after.y).toBeCloseTo(before.y);
        view.showRender(0);
        run('focused', 2);
        expect(seen(0).distanceTo(before)).toBeLessThan(0.01);
    });

    it('turns the things around the planet together with it, and leaves them upright', () => {
        const { view, run, mesh, companion } = setup();
        const start = mesh.quaternion.clone();
        const none = new THREE.Quaternion();
        const planetTurn = () => mesh.quaternion.clone().multiply(start.clone().invert());

        run('focused', 2);
        expect(companion.quaternion.angleTo(none)).toBeGreaterThan(0.1);
        expect(companion.quaternion.angleTo(planetTurn())).toBeLessThan(0.02);
        const before = companion.quaternion.clone();
        view.rotate(0.6, 0.3);
        run('focused', 0.1);
        expect(companion.quaternion.angleTo(before)).toBeGreaterThan(0.5);
        expect(companion.quaternion.angleTo(planetTurn())).toBeLessThan(0.02);
        view.showRender(3);
        run('focused', 2);
        expect(companion.quaternion.angleTo(planetTurn())).toBeLessThan(0.02);
        run('focusOut', 2);
        const { x, z } = companion.quaternion;
        expect(Math.hypot(x, z)).toBeCloseTo(0);
    });

    it('does not turn back after zooming out, it only straightens up', () => {
        const { view, run, mesh, companion } = setup();
        run('focused', 2);
        view.rotate(2.5, 0);
        run('focused', 0.1);
        const planet = mesh.quaternion.clone();
        const around = companion.quaternion.clone();
        let longest = 0;
        for (let i = 0; i < 120; i++) {
            const last = mesh.quaternion.clone();
            run('focusOut', 1 / 60);
            longest = Math.max(longest, last.angleTo(mesh.quaternion));
        }
        expect(longest).toBeLessThan(0.05);
        expect(companion.quaternion.angleTo(around)).toBeLessThan(1);
        expect(mesh.quaternion.angleTo(planet)).toBeLessThan(1 + 120 * 0.02);
    });

    it('can come close again before it has straightened up, without a jump', () => {
        const { run, mesh, companion } = setup();
        run('focused', 2);
        run('focusOut', 0.3);
        const planet = mesh.quaternion.clone();
        const around = companion.quaternion.clone();
        run('focused', 1 / 60);
        expect(mesh.quaternion.angleTo(planet)).toBeLessThan(0.1);
        expect(companion.quaternion.angleTo(around)).toBeLessThan(0.1);
    });

    it('turning by hand does nothing before the planet is close', () => {
        const { view, run, mesh } = setup();
        run('follow', 0.1);
        const { y } = mesh.rotation;
        view.rotate(1, 1);
        view.release();
        expect(mesh.rotation.y).toBe(y);
    });

    it('keeps its own rotation running underneath and spins on after zooming out', () => {
        const { run, mesh } = setup();
        mesh.rotation.set(0.3, 12.5, 0);
        run('focused', 1);
        run('focusOut', 1);
        expect(mesh.rotation.x).toBeCloseTo(0.3);
        const { y } = mesh.rotation;
        run('follow', 1);
        expect(mesh.rotation.y).toBeCloseTo(y + 60 * 0.01);
    });
});
