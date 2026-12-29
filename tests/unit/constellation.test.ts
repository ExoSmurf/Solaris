/** @vitest-environment jsdom */
import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { camera as cameraConfig } from '../../src/config/settings.ts';
import { constellations } from '../../src/config/constellations.ts';
import { reviewGroups } from '../../src/config/reviews.ts';
import type { CameraMode } from '../../src/scene/camera/cameraRig.ts';
import { starBrightness } from '../../src/scene/backdrop.ts';
import { createConstellations, edgeProgress } from '../../src/scene/world/constellation.ts';

const EDGE_COUNT = constellations[0].edges.length;

function setup(mode: CameraMode, aspect = 16 / 9) {
    const camera = new THREE.PerspectiveCamera(cameraConfig.fov.default, aspect, 1, 1000);
    const { position, look } = cameraConfig.stars;
    camera.position.set(position.x, position.y, position.z);
    camera.lookAt(look.x, look.y, look.z);
    camera.updateMatrixWorld();
    const constellation = createConstellations({ camera, cameraRig: { mode, phaseProgress: 0.5, skyIndex: 0 }, starMaterial: new THREE.PointsMaterial() });
    return { constellation, lines: constellation.list[0].lines };
}

const buttons = () => [...document.querySelectorAll<HTMLElement>('#reviewStars button')];
const places = () => buttons().map((button) => button.style.transform.match(/-?[\d.]+(?=px)/g)?.map(Number) ?? []);

beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    vi.stubGlobal('innerWidth', 1600);
    vi.stubGlobal('innerHeight', 900);
    document.body.innerHTML = `<div id="reviewStars">${'<button></button>'.repeat(7)}</div>`;
});

describe('constellation', () => {
    it('puts the buttons on its corners, in the left part of the screen', () => {
        setup('stars').constellation.update(0.016);
        const [near, top, , , bottom, , left] = places();
        expect(top[1]).toBeLessThan(near[1]);
        expect(bottom[1]).toBeGreaterThan(near[1]);
        expect(left[0]).toBeLessThan(near[0]);
        expect(left[0]).toBeGreaterThan(200);
        for (const [x, y] of places()) {
            expect(x).toBeLessThan(900);
            expect(y).toBeGreaterThan(80);
            expect(y).toBeLessThan(820);
        }
    });

    it('shows no lines and leaves the buttons alone until the camera arrives', () => {
        const { constellation, lines } = setup('toStars');
        constellation.update(0.016);
        expect(lines.visible).toBe(false);
        expect(buttons()[0].style.transform).toBe('');
    });

    it('lights up the chosen star and only the edges next to it', () => {
        const { constellation, lines } = setup('stars');
        const color = new THREE.Color();
        const brightness = (i: number) => {
            lines.getColorAt(i, color);
            return color.r + color.g + color.b;
        };
        constellation.showReview(1);
        constellation.update(0.016);
        const edges = Array.from({ length: EDGE_COUNT }, (_, i) => brightness(i));
        const lit = Math.max(...edges);
        expect(constellation.list[1].lines.visible).toBe(false);
        expect(edges.flatMap((value, i) => (value === lit ? [i] : []))).toEqual([0, 5]);
        const shine = (constellation.list[0].object.children[0] as THREE.Points).geometry.getAttribute('shine');
        expect(Array.from(shine.array)).toEqual([0, 1, 0, 0, 0, 0, 0]);
    });
});

describe('constellation shapes', () => {
    it('have one star for each review and edges only between their own stars', () => {
        expect(constellations.map(({ stars }) => stars.length)).toEqual(reviewGroups.map(({ reviews }) => reviews.length));
        for (const { stars, edges } of constellations) {
            expect(new Set(edges.flat())).toEqual(new Set(stars.keys()));
        }
    });
});

describe('edgeProgress', () => {
    it('draws the edges one after another', () => {
        expect(edgeProgress(0, 0)).toBe(0);
        expect(edgeProgress(0, 0.3)).toBeGreaterThan(edgeProgress(1, 0.3));
        expect(edgeProgress(EDGE_COUNT - 1, 0.3)).toBe(0);
        expect(edgeProgress(EDGE_COUNT - 1, 5)).toBe(1);
    });
});

describe('starfield', () => {
    it('has many faint stars and few bright ones', () => {
        const stars = Array.from({ length: 1000 }, (_, i) => starBrightness(i / 999));
        expect(Math.min(...stars)).toBeGreaterThan(0);
        expect(Math.max(...stars)).toBeCloseTo(1);
        expect(stars.filter((value) => value > 0.7).length).toBeLessThan(200);
        expect(stars.filter((value) => value < 0.3).length).toBeGreaterThan(400);
    });
});
