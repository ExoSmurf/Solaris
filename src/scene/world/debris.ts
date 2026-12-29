import * as THREE from 'three';
import type { DebrisConfig } from '../../config/systems.ts';
import { jitterNoise } from '../math.ts';

interface Piece {
    angle: number;
    speed: number;
    radius: number;
    plane: THREE.Quaternion;
    scale: THREE.Vector3;
    tumbleAxis: THREE.Vector3;
    tumbleSpeed: number;
}

/** Longest line inside a cube with side 1. A tumbling piece never reaches further than half of it. */
const CUBE_DIAGONAL = Math.sqrt(3);

/** Random-looking number from `min` to `max`, always the same for the same seed. */
const between = (seed: number, min: number, max: number) => min + ((jitterNoise(seed) + 1) / 2) * (max - min);

/**
 * Pieces of rock around a planet. Every ring has its own distance, computed so that rings never touch each other
 * or the planet. Pieces of one ring fly at the same speed, so they cannot catch up with each other either.
 * @param model - model of one piece; its first mesh is used for all of them
 * @param planetRadius - radius of the sphere around the planet
 */
export function createDebris(model: THREE.Object3D, { rings, gap }: Pick<DebrisConfig, 'rings' | 'gap'>, planetRadius: number) {
    const source = model.getObjectByProperty('isMesh', true) as THREE.Mesh;
    source.geometry.computeBoundingBox();
    const size = source.geometry.boundingBox!.getSize(new THREE.Vector3());
    const unit = 1 / Math.max(size.x, size.y, size.z);
    const pieces: Piece[] = [];
    let edge = planetRadius;

    rings.forEach((ring, ringIndex) => {
        const reach = (ring.size * CUBE_DIAGONAL) / 2;
        const radius = edge + gap + reach;
        edge = radius + reach;
        const plane = new THREE.Quaternion().setFromEuler(new THREE.Euler(ring.tilt.x, 0, ring.tilt.z));
        const step = (Math.PI * 2) / ring.count;

        for (let i = 0; i < ring.count; i++) {
            const seed = ringIndex * 100 + i * 10;
            pieces.push({
                angle: step * (i + between(seed, -0.25, 0.25)),
                speed: ring.speed,
                radius,
                plane,
                scale: new THREE.Vector3(1, between(seed + 1, 0.5, 1), between(seed + 2, 0.5, 1)).multiplyScalar(ring.size * unit * between(seed + 3, 0.6, 1)),
                tumbleAxis: new THREE.Vector3(jitterNoise(seed + 4), jitterNoise(seed + 5), jitterNoise(seed + 6)).normalize(),
                tumbleSpeed: between(seed + 7, 0.004, 0.02),
            });
        }
    });

    const object = new THREE.InstancedMesh(source.geometry, source.material, pieces.length);
    object.frustumCulled = false;
    const matrix = new THREE.Matrix4();
    const position = new THREE.Vector3();
    const rotation = new THREE.Quaternion();
    let time = 0;

    /**
     * Moves the pieces along their orbits.
     * @param frames - number of 60 FPS frames that passed
     */
    function update(frames = 1) {
        time += frames;
        pieces.forEach(({ angle, speed, radius, plane, scale, tumbleAxis, tumbleSpeed }, i) => {
            const now = angle + speed * time;
            position.set(Math.cos(now) * radius, 0, Math.sin(now) * radius).applyQuaternion(plane);
            object.setMatrixAt(i, matrix.compose(position, rotation.setFromAxisAngle(tumbleAxis, tumbleSpeed * time), scale));
        });
        object.instanceMatrix.needsUpdate = true;
    }

    update(0);

    return {
        object,
        update,

        /** Distance from the middle of the planet to the furthest point any piece can reach. */
        reach: edge,

        /** Releases the GPU memory. */
        dispose() {
            object.dispose();
            source.geometry.dispose();
            const material = source.material as THREE.MeshStandardMaterial;
            material.map?.dispose();
            material.dispose();
        },
    };
}
