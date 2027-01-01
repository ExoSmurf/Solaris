import * as THREE from 'three';
import { courier } from '../../config/courier.ts';
import type { Card } from './card.ts';

/** Distance at which the plane of the button covers nothing. */
const NOWHERE = 1e5;

/** Cuts the middle of a picture so that it fills a box of other proportions. */
export function cropTo(texture: THREE.Texture, ratio: number, boxRatio: number) {
    const part = boxRatio / ratio;
    texture.repeat.set(Math.min(1, part), Math.min(1, 1 / part));
    texture.offset.set((1 - texture.repeat.x) / 2, (1 - texture.repeat.y) / 2);
}

/**
 * A card with a render and a white border.
 * @param edge - lower edge of the button, which covers the card when Exo hides it
 */
export function createCardModel(texture: THREE.Texture, edge: THREE.Plane, side: THREE.Plane) {
    const object = new THREE.Group();
    const ownEdge = edge.clone();
    const shape = new THREE.PlaneGeometry(1, 1);
    const look = { clippingPlanes: [ownEdge, side], clipIntersection: true };
    const border = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ ...look, color: '#f6f2ff' }));
    const picture = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ ...look, map: texture }));
    picture.position.z = 1;
    object.add(border, picture);

    return {
        object,

        /** Puts the model where the card is. */
        pose({ x, y, turn, width, height, ratio, scale, layer, isBehindButton }: Card) {
            const line = courier.card.border * 2 * Math.min(1, courier.card.width * 2 / width);
            ownEdge.constant = isBehindButton ? edge.constant : NOWHERE;
            object.position.set(x.value, y.value, layer);
            object.rotation.z = turn.value;
            object.scale.set(scale, scale, 1);
            border.scale.set(width, height, 1);
            picture.scale.set(width - line, height - line, 1);
            cropTo(texture, ratio, (width - line) / (height - line));
        },

        /** Frees the GPU memory. */
        dispose() {
            shape.dispose();
            texture.dispose();
            border.material.dispose();
            picture.material.dispose();
        },
    };
}
