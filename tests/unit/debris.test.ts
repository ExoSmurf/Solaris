import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { systems } from '../../src/config/systems.ts';
import { createDebris } from '../../src/scene/world/debris.ts';

const PYROX_RADIUS = 0.46;
const BLACK_HOLE_RADIUS = 3.75;
const config = systems.blackhole.bodies.find(({ id }) => id === 'pyrox')!;
const makeModel = () => new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.125, 0.125), new THREE.MeshStandardMaterial());

/** Middle and reach of every piece at this moment. */
function spheres(object: THREE.InstancedMesh) {
    const matrix = new THREE.Matrix4();
    return Array.from({ length: object.count }, (_, i) => {
        object.getMatrixAt(i, matrix);
        const size = new THREE.Vector3().setFromMatrixScale(matrix).multiplyScalar(0.125);
        return { center: new THREE.Vector3().setFromMatrixPosition(matrix), radius: size.length() / 2 };
    });
}

describe('createDebris', () => {
    it('pieces never touch each other or the planet, however long they fly', () => {
        const { object, update, reach } = createDebris(makeModel(), config.debris!, PYROX_RADIUS);
        let closest = Infinity;
        for (let i = 0; i < 3000; i++) {
            update(7);
            const pieces = spheres(object);
            pieces.forEach(({ center, radius }, a) => {
                closest = Math.min(closest, center.length() - radius - PYROX_RADIUS);
                expect(center.length() + radius).toBeLessThanOrEqual(reach);
                for (const other of pieces.slice(a + 1)) closest = Math.min(closest, center.distanceTo(other.center) - radius - other.radius);
            });
        }
        expect(closest).toBeGreaterThan(0);
    });

    it('stays away from the black hole', () => {
        const { reach } = createDebris(makeModel(), config.debris!, PYROX_RADIUS);
        expect(Math.abs(config.position!.z!) - reach).toBeGreaterThan(BLACK_HOLE_RADIUS);
    });

    it('has pieces of many sizes', () => {
        const { object } = createDebris(makeModel(), config.debris!, PYROX_RADIUS);
        const sizes = spheres(object).map(({ radius }) => radius);
        expect(sizes.length).toBeGreaterThan(15);
        expect(Math.max(...sizes) / Math.min(...sizes)).toBeGreaterThan(2.5);
    });
});
