import * as THREE from 'three';

const COLUMNS = 22;
/** Sizes compared with half of the planet. */
const WIDTH = 2.55;
const HEIGHT = 1.26;
const THICKNESS = 0.45;
const COVER = 0.72;
/** Clouds end near the edges, so they never hang in the air next to the planet. */
const REACH = 0.98;

const noise = (x: number, y: number, z: number) =>
    Math.sin(x * 2.1 + z) * Math.cos(y * 2.7 - x) + 0.6 * Math.sin(z * 4.3 + y * 3.1 + x * 1.7);

/**
 * Flat clouds of blocks over all six sides of a planet.
 * @param half - half of the width of the planet
 */
export function createClouds(half: number) {
    const size = (half * WIDTH) / COLUMNS;
    const matrices: THREE.Matrix4[] = [];
    for (let side = 0; side < 6; side++) {
        const axis = side >> 1;
        for (let n = 0; n < COLUMNS ** 2; n++) {
            const across = ((n % COLUMNS) + 0.5) * size - (half * WIDTH) / 2;
            const along = (Math.floor(n / COLUMNS) + 0.5) * size - (half * WIDTH) / 2;
            const place = new THREE.Vector3()
                .setComponent(axis, (side % 2 ? 1 : -1) * half * HEIGHT)
                .setComponent((axis + 1) % 3, across)
                .setComponent((axis + 2) % 3, along);
            const isEmpty = noise((place.x / half) * 1.15, (place.y / half) * 1.7, (place.z / half) * 1.15) < COVER;
            if (isEmpty || Math.max(Math.abs(across), Math.abs(along)) > half * REACH) continue;
            const scale = new THREE.Vector3(size, size, size).setComponent(axis, size * THICKNESS);
            matrices.push(new THREE.Matrix4().makeScale(scale.x, scale.y, scale.z).setPosition(place));
        }
    }
    const material = new THREE.MeshLambertMaterial({ color: 0x7f8796, emissive: 0x10141a });
    const clouds = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, matrices.length);
    matrices.forEach((matrix, i) => clouds.setMatrixAt(i, matrix));
    return clouds;
}
