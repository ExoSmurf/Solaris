import * as THREE from 'three';
import { screenRadius } from './hud/lockBrackets.ts';

const scratch = new THREE.Vector3();

/**
 * Rzutuje środek ciała na ekran w pikselach.
 * @param position - pozycja w świecie
 * @param worldRadius - promień ciała w jednostkach świata
 * @returns null, gdy poza kadrem
 */
export function projectToScreen(position: THREE.Vector3, worldRadius: number, camera: THREE.PerspectiveCamera) {
    scratch.copy(position).project(camera);
    if (scratch.z < -1 || scratch.z > 1) return null;
    return {
        center: {
            x: ((scratch.x + 1) / 2) * window.innerWidth,
            y: ((1 - scratch.y) / 2) * window.innerHeight,
        },
        radius: screenRadius(worldRadius, camera.position.distanceTo(position), camera.fov, window.innerHeight),
    };
}
