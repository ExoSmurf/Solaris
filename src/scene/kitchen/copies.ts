import type { InstancedMesh } from 'three';

/**
 * Sends only the used copies of a mesh to the GPU. Without copies nothing is sent, because an empty range means the whole list there.
 */
export function sendCopies({ count, instanceMatrix, instanceColor }: InstancedMesh) {
    if (!count) return;
    for (const attribute of [instanceMatrix, instanceColor!]) {
        attribute.clearUpdateRanges();
        attribute.addUpdateRange(0, count * attribute.itemSize);
        attribute.needsUpdate = true;
    }
}
