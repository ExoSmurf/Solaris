import * as THREE from 'three';

/** A slightly bigger box behind a box. Its visible edge looks like light from behind. */
export function createRim(mesh: THREE.Mesh, material: THREE.Material, width: number) {
    mesh.geometry.computeBoundingBox();
    const box = mesh.geometry.boundingBox!;
    const size = box.getSize(new THREE.Vector3());
    const middle = box.getCenter(new THREE.Vector3());
    const shell = new THREE.BoxGeometry(size.x + width * 2, size.y + width * 2, size.z + width * 2);
    shell.translate(middle.x, middle.y, middle.z);
    return new THREE.Mesh(shell, material);
}
