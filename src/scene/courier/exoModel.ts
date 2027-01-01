import * as THREE from 'three';
import { courier } from '../../config/courier.ts';
import type { Exo } from './exo.ts';
import { createRim } from './rim.ts';

const { pixel, rim: rimColor } = courier.exo;
/** Depth of the reaching arm: in front of the card, which is in front of the head. */
const ARM_LAYER = 300;
/** The skin is almost black, so it shines a little by itself. */
const GLOW = 0.55;
const RIM_WIDTH = 0.22;

/**
 * The character from the kitchen, ready to hang behind the button.
 * @param guide - model with the joints as named nodes. It is copied, so the kitchen can use the same one.
 * @param planes - what lies behind all these planes is covered by the button
 */
export function createExoModel(guide: THREE.Object3D, planes: THREE.Plane[]) {
    const root = new THREE.Group();
    const body = (guide.getObjectByName('guide') ?? guide).clone(true);
    const rim = new THREE.MeshBasicMaterial({ color: rimColor, side: THREE.BackSide, clippingPlanes: planes, clipIntersection: true });
    const materials = new Map<THREE.Material, THREE.MeshLambertMaterial>();
    const limb = (name: string) => body.getObjectByName(name)!;

    /** Copies a material of the model. Both parts of the skin keep their kind: a solid one and a transparent suit over it. */
    function copyMaterial(source: THREE.MeshStandardMaterial) {
        const known = materials.get(source);
        if (known) return known;
        const { map, transparent, side, depthWrite } = source;
        const material = new THREE.MeshLambertMaterial({ map, transparent, side, depthWrite, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: GLOW, clippingPlanes: planes, clipIntersection: true });
        materials.set(source, material);
        return material;
    }

    const boxes: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = [];
    body.traverse((node) => {
        if (node instanceof THREE.Mesh) boxes.push(node);
    });
    for (const box of boxes) {
        const isSuit = box.material.transparent;
        box.material = copyMaterial(box.material) as unknown as THREE.MeshStandardMaterial;
        if (!isSuit) box.add(createRim(box, rim, RIM_WIDTH + (box.parent === limb('head') ? 0.5 : 0.25)));
    }
    body.scale.setScalar(pixel);
    body.position.set(0, 0, 0);

    root.add(body);

    const turn = new THREE.Quaternion();
    const armTurn = new THREE.Quaternion();
    const forward = new THREE.Vector3();
    const axis = new THREE.Vector3(0, 0, 1);
    const places = { leftArm: limb('leftArm').position.clone(), rightArm: limb('rightArm').position.clone() };

    function bend(side: 'left' | 'right', { upper, forearm }: { upper: number; forearm: number }, layer: number) {
        const arm = limb(`${side}Arm`);
        arm.quaternion.copy(turn).multiply(armTurn.setFromAxisAngle(axis, upper + Math.PI / 2));
        arm.position.copy(places[`${side}Arm`]).add(forward.set(0, 0, layer / pixel).applyQuaternion(turn));
        limb(`${side}Elbow`).rotation.set(0, 0, forearm - upper);
    }

    return {
        object: root,

        /** Puts the model in the pose from the simulation. */
        pose(exo: Exo) {
            const { x, y, lean, twist, tilt, yaw, pitch } = exo.springs;
            body.visible = !exo.isHidden;
            body.position.set(x.value, y.value, 0);
            body.rotation.set(0, twist.value, Math.PI + lean.value);
            turn.copy(body.quaternion).invert();
            for (const name of ['head', 'body', 'rightArm', 'rightLeg', 'leftLeg']) limb(name).visible = !exo.isArmOnly;
            limb('head').rotation.set(pitch.value, yaw.value, tilt.value);
            limb('leftArm').scale.setScalar(exo.armScale);
            bend('left', exo.arm, ARM_LAYER);
            bend('right', exo.holdingArm, 0);
        },

        /** Frees the GPU memory. The pictures of the skin belong to the model of the kitchen. */
        dispose() {
            root.traverse((node) => {
                if (!(node instanceof THREE.Mesh)) return;
                if (!boxes.includes(node)) node.geometry.dispose();
                node.material.dispose();
            });
        },
    };
}
