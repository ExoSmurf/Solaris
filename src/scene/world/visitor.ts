import * as THREE from 'three';
import type { VisitorConfig } from '../../config/systems.ts';
import type { Spacecraft } from './spacecraft.ts';

/** The light of the sun is strong, and white walls would glow like a star. */
const DIMMED = 0x7c7c86;

/**
 * A spacecraft that circles around a planet, with its belly always to the ground.
 * @param bodyId - id of that planet
 * @param planetRadius - radius of the sphere around the planet
 */
export function createVisitor({ model, size, distance, tilt, speed }: VisitorConfig, bodyId: string, planetRadius: number, spacecraft: Spacecraft) {
    const geometry = spacecraft.read(model).scale(size, size, size).translate(0, distance * planetRadius, 0);
    const material = new THREE.MeshLambertMaterial({ vertexColors: true, color: DIMMED, emissive: 0x14121c });
    const craft = new THREE.Mesh(geometry, material);
    const plane = new THREE.Group().add(craft);
    plane.rotation.z = Math.PI / 2 - tilt;
    const object = new THREE.Group().add(plane);

    return {
        bodyId,
        object,

        /** Writes its place in the world to `target`. */
        findPlace(target: THREE.Vector3) {
            craft.localToWorld(target.set(0, distance * planetRadius, 0));
        },

        /** Moves it by `frames` 60 FPS frames. */
        update(frames: number) {
            craft.rotateX(speed * frames);
        },

        /** Frees the GPU memory. */
        dispose() {
            geometry.dispose();
            material.dispose();
        },
    };
}
