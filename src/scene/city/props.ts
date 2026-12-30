import * as THREE from 'three';
import { cityLight } from '../../config/city.ts';
import type { Place } from './blockGrid.ts';
import { createPropMaterial } from './cityMaterials.ts';

/** One box of a small model; with `glow` it shines in this color. */
export interface Part {
    color: number;
    at: Place;
    size: Place;
    glow?: number;
}

export const GRAY = 0x9a9eab;
export const DARK = 0x4a4d5a;
export const LAMP = 0x222222;
const GLOW_POWER = 2.6;

function modelGeometry(parts: Part[]) {
    const box = new THREE.BoxGeometry(1, 1, 1);
    const corners = box.attributes.position.count;
    const position: number[] = [];
    const normal: number[] = [];
    const colors: number[] = [];
    const light: number[] = [];
    const index: number[] = [];
    parts.forEach(({ color, at, size, glow }, i) => {
        const piece = box.clone().scale(...size).translate(...at);
        const paint = new THREE.Color(color).toArray();
        const shine = new THREE.Color(glow ?? 0).multiplyScalar(GLOW_POWER).toArray();
        position.push(...piece.attributes.position.array);
        normal.push(...box.attributes.normal.array);
        for (let corner = 0; corner < corners; corner += 1) {
            colors.push(...paint);
            light.push(...shine);
        }
        index.push(...Array.from(box.index!.array, (corner) => corner + i * corners));
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setAttribute('light', new THREE.Float32BufferAttribute(light, 3));
    geometry.setIndex(index);
    return geometry;
}

/**
 * Many copies of one small model made of boxes, such as ships or drones.
 */
export function createCopies(parts: Part[], count: number) {
    const mesh = new THREE.InstancedMesh(modelGeometry(parts), createPropMaterial(cityLight), count);
    mesh.frustumCulled = false;
    return mesh;
}
