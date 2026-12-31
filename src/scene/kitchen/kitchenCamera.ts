import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { kitchenView, plate } from '../../config/kitchen.ts';
import { viewportSize } from '../../lib/viewport.ts';
import { HALF } from './ground.ts';
import type { Ground } from './ground.ts';

/**
 * Camera at the plate, counted in blocks. It is not the camera of the page: the page takes its pose from it.
 * The right mouse button turns it, the wheel zooms, and the left button is left for the brushes.
 */
export function createKitchenCamera({ cellAt, surface }: Ground) {
    const { target, direction, distance, fov, shiftY } = kitchenView;
    const middle = new THREE.Vector3(...target);
    const camera = new THREE.PerspectiveCamera(fov, 1, 10, 6000);
    const ray = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let controls: OrbitControls | null = null;
    camera.position.set(...direction).setLength(distance).add(middle);
    camera.lookAt(middle);

    function cellOnRay(t: number) {
        const { origin, direction: way } = ray.ray;
        return cellAt(Math.floor(origin.x + way.x * t + HALF), Math.floor(origin.z + way.z * t + HALF));
    }

    return {
        camera,

        /** Point at which the camera looks. */
        middle,

        /**
         * Listens to the mouse over this element. Returns the function that stops it.
         * New controls look at zero, so they are updated at once. Otherwise the camera would jerk at the end of the flight.
         */
        attach(surfaceElement: HTMLElement, onTurn: () => void) {
            const orbit = new OrbitControls(camera, surfaceElement);
            orbit.target.copy(middle);
            orbit.enablePan = false;
            orbit.enableDamping = true;
            orbit.minDistance = kitchenView.minDistance;
            orbit.maxDistance = kitchenView.maxDistance;
            orbit.maxPolarAngle = kitchenView.maxPolarAngle;
            orbit.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
            orbit.touches = { ONE: null, TWO: THREE.TOUCH.DOLLY_ROTATE };
            orbit.autoRotateSpeed = 0.8;
            orbit.addEventListener('start', onTurn);
            orbit.update();
            controls = orbit;
            return () => {
                orbit.dispose();
                if (controls === orbit) controls = null;
            };
        },

        /** Moves the camera by one frame. It only moves when the visitor is there. */
        update(isActive: boolean, isTurning: boolean) {
            const { width, height } = viewportSize();
            const aspect = width / height;
            camera.setViewOffset(aspect, 1, 0, -shiftY, aspect, 1);
            camera.aspect = aspect;
            camera.updateProjectionMatrix();
            if (!controls) return;
            controls.enabled = isActive;
            controls.autoRotate = isTurning;
            if (isActive) controls.update();
        },

        /** Angle of the camera around the plate. */
        get angle() { return Math.atan2(camera.position.x - middle.x, camera.position.z - middle.z); },

        /**
         * The cell of the ground under the pointer, or -1. With `level` it is the cell under a flat plane at this height,
         * so the brush does not jump while the ground under it grows.
         */
        pick(x: number, y: number, level?: number) {
            const { width, height } = viewportSize();
            camera.updateMatrixWorld();
            ray.setFromCamera(pointer.set((x / width) * 2 - 1, 1 - (y / height) * 2), camera);
            const { origin, direction: way } = ray.ray;
            if (way.y >= 0) return -1;
            if (level !== undefined) return cellOnRay((level - origin.y) / way.y);
            const end = -origin.y / way.y;
            for (let t = (plate.highest - origin.y) / way.y; t <= end + 1; t += 0.7) {
                const cell = cellOnRay(t);
                if (cell >= 0 && origin.y + way.y * t <= surface(cell) + 0.4) return cell;
            }
            return -1;
        },
    };
}
