import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type Spacecraft = ReturnType<typeof readSpacecraft>;

/** Gives every corner of the box the same color. */
function paint(box: THREE.BufferGeometry, name: string, { r, g, b }: THREE.Color) {
    const { count } = box.attributes.position;
    box.setAttribute(name, new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [r, g, b]).flat(), 3));
}

/** Joins the boxes of one model into one geometry: `color` is the paint of each box, and `light` how it shines by itself. */
function joinBoxes({ children }: THREE.Object3D) {
    return mergeGeometries((children as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[]).map((node) => {
        node.updateMatrix();
        const box = node.geometry.clone().applyMatrix4(node.matrix);
        const { color, emissive, emissiveIntensity } = node.material;
        paint(box, 'color', color);
        paint(box, 'light', emissive.clone().multiplyScalar(emissiveIntensity));
        return box;
    }));
}

/**
 * Prepares the models from `spacecraftModel`: satellites, their stations, small ships and the drone of the city, by their names in the file.
 * Every reading makes new geometries, so each system and the city can free their own.
 */
export function readSpacecraft(file: THREE.Object3D) {
    const models = new Map(file.children.map((model) => [model.name, model]));
    const read = (name: string) => {
        const model = models.get(name);
        if (!model) throw new Error(`There is no ${name} among the spacecraft`);
        return joinBoxes(model);
    };
    const readAll = (kind: string) => [...models.keys()].filter((name) => name.startsWith(kind)).map(read);
    return { read, readAll };
}
