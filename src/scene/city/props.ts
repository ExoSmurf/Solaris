import * as THREE from 'three';
import { cityLight } from '../../config/city.ts';
import { createPropMaterial } from './cityMaterials.ts';

/**
 * Many copies of one small model, such as ships or drones.
 */
export function createCopies(geometry: THREE.BufferGeometry, count: number) {
    const mesh = new THREE.InstancedMesh(geometry, createPropMaterial(cityLight), count);
    mesh.frustumCulled = false;
    return mesh;
}
