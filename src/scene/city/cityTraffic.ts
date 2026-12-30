import * as THREE from 'three';
import { city } from '../../config/city.ts';
import { hash } from './blockGrid.ts';
import { DARK, GRAY, LAMP, createCopies } from './props.ts';
import type { Part } from './props.ts';

/** Small ships, about three blocks long, that show how big the city is. They fly along +z. */
const SHIPS: Part[][] = [
    [
        { color: GRAY, at: [0, 0, 0.2], size: [0.9, 0.7, 2] },
        { color: DARK, at: [0, 0.45, 0.5], size: [0.5, 0.3, 0.7] },
        { color: 0xc9832f, at: [0, 0, 1.35], size: [0.6, 0.45, 0.4] },
        { color: GRAY, at: [-0.85, 0.1, -0.4], size: [0.9, 0.16, 1] },
        { color: GRAY, at: [0.85, 0.1, -0.4], size: [0.9, 0.16, 1] },
        { color: DARK, at: [-1.35, 0.35, -0.5], size: [0.16, 0.9, 0.9] },
        { color: DARK, at: [1.35, 0.35, -0.5], size: [0.16, 0.9, 0.9] },
        { color: LAMP, at: [-0.25, 0, -0.95], size: [0.3, 0.3, 0.3], glow: 0x8fb8ff },
        { color: LAMP, at: [0.25, 0, -0.95], size: [0.3, 0.3, 0.3], glow: 0x8fb8ff },
    ],
    [
        { color: DARK, at: [0, 0, 0], size: [0.5, 0.4, 3] },
        { color: GRAY, at: [0, 0.1, 1.5], size: [1, 0.8, 0.8] },
        { color: 0x2f8f9c, at: [0, 0, 0.4], size: [1.3, 1, 1] },
        { color: 0xa8433a, at: [0, 0, -0.8], size: [1.3, 1, 1] },
        { color: LAMP, at: [0, 0, -1.6], size: [0.6, 0.4, 0.3], glow: 0xffb070 },
        { color: LAMP, at: [0, 0.25, 1.92], size: [0.7, 0.2, 0.05], glow: 0xffe2b0 },
    ],
    [
        { color: GRAY, at: [0, 0, 0], size: [0.7, 0.7, 0.9] },
        { color: 0x3f5fc4, at: [-1.1, 0, 0], size: [1.2, 0.1, 0.8] },
        { color: 0x3f5fc4, at: [1.1, 0, 0], size: [1.2, 0.1, 0.8] },
        { color: LAMP, at: [0, 0, 0.5], size: [0.4, 0.4, 0.2], glow: 0xa06bff },
        { color: 0xd9a441, at: [0, 0, -0.6], size: [0.4, 0.4, 0.3] },
    ],
];
/** How fast a ship grows at the start of its way and shrinks at the end. */
const SHIP_FADE = 14;

/**
 * Small ships around the city: some fly on their ways, some are parked.
 */
export function createCityTraffic() {
    const group = new THREE.Group();
    const dummy = new THREE.Object3D();
    const ahead = new THREE.Vector3();

    function addCopies(parts: Part[], count: number) {
        const mesh = createCopies(parts, count);
        group.add(mesh);
        return mesh;
    }

    const flights = city.routes.flatMap(({ points, ships, duration }, r) => {
        const curve = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)));
        return Array.from({ length: ships }, (_, i) => ({ curve, duration, model: (i + r) % SHIPS.length, start: (i + hash(r, i) * 0.6) / ships }));
    });
    const fleets = SHIPS.map((parts, model) => {
        const own = flights.filter((flight) => flight.model === model);
        return { flights: own, mesh: addCopies(parts, own.length) };
    });
    const parked = addCopies(SHIPS[0], city.parkedShips.length);
    city.parkedShips.forEach(([x, y, z], i) => {
        dummy.position.set(x, y, z);
        dummy.rotation.y = x > 0 ? -Math.PI / 2 : Math.PI / 2;
        dummy.scale.setScalar(2);
        dummy.updateMatrix();
        parked.setMatrixAt(i, dummy.matrix);
    });

    return {
        group,

        /** Moves the ships to this second. */
        update(seconds: number) {
            for (const { flights: own, mesh } of fleets) {
                own.forEach(({ curve, duration, start }, i) => {
                    const way = (start + seconds / duration) % 1;
                    curve.getPointAt(way, dummy.position);
                    dummy.lookAt(curve.getTangentAt(way, ahead).add(dummy.position));
                    dummy.scale.setScalar(Math.min(1, way * SHIP_FADE, (1 - way) * SHIP_FADE) * 1.15);
                    dummy.updateMatrix();
                    mesh.setMatrixAt(i, dummy.matrix);
                });
                mesh.instanceMatrix.needsUpdate = true;
            }
        },
    };
}
