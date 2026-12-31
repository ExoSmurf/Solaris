import * as THREE from 'three';
import { city } from '../../config/city.ts';
import { hash } from './blockGrid.ts';
import type { Spacecraft } from '../world/spacecraft.ts';
import { createCopies } from './props.ts';

/** How fast a ship grows at the start of its way and shrinks at the end. */
const SHIP_FADE = 14;

/**
 * Small ships around the city: some fly on their ways, some are parked.
 */
export function createCityTraffic(spacecraft: Spacecraft) {
    const ships = spacecraft.readAll('ship');
    const group = new THREE.Group();
    const dummy = new THREE.Object3D();
    const ahead = new THREE.Vector3();

    function addCopies(ship: THREE.BufferGeometry, count: number) {
        const mesh = createCopies(ship, count);
        group.add(mesh);
        return mesh;
    }

    const flights = city.routes.flatMap(({ points, ships: count, duration }, r) => {
        const curve = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)));
        return Array.from({ length: count }, (_, i) => ({ curve, duration, model: (i + r) % ships.length, start: (i + hash(r, i) * 0.6) / count }));
    });
    const fleets = ships.map((ship, model) => {
        const own = flights.filter((flight) => flight.model === model);
        return { flights: own, mesh: addCopies(ship, own.length) };
    });
    const parked = addCopies(ships[0], city.parkedShips.length);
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
