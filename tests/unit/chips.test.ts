import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createChips } from '../../src/scene/world/chips.ts';

const HALF = 4;
const { isMissing } = createChips(new THREE.Box3(new THREE.Vector3().setScalar(-HALF), new THREE.Vector3().setScalar(HALF)));
const middles = Array.from({ length: HALF * 2 }, (_, i) => i - HALF + 0.5);

describe('createChips', () => {
    it('breaks off every corner, and nothing in the middle of a side', () => {
        for (const x of [-3.9, 3.9]) for (const y of [-3.5, 3.5]) for (const z of [-3.5, 3.5]) expect(isMissing(new THREE.Vector3(x, y, z))).toBe(true);
        for (const u of [-0.5, 0.5]) for (const v of [-0.5, 0.5]) expect(isMissing(new THREE.Vector3(3.9, u, v))).toBe(false);
    });

    it('two sides that share a block on an edge agree about it', () => {
        for (const along of middles) {
            const fromSide = isMissing(new THREE.Vector3(3.9, 3.5, along));
            expect(isMissing(new THREE.Vector3(3.5, 3.9, along))).toBe(fromSide);
        }
    });
});
