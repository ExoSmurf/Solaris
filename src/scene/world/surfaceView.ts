import * as THREE from 'three';
import { bodyInfo } from '../../config/info.ts';
import { renderPlaces } from '../../config/renders.ts';
import { surface } from '../../config/settings.ts';
import type { CameraMode, CameraRig } from '../camera/cameraRig.ts';
import type { CelestialBody } from './body.ts';
import { isMotionReduced } from '../../lib/reducedMotion.ts';
import { viewportSize } from '../../lib/viewport.ts';

export type SurfaceView = ReturnType<typeof createSurfaceView>;

interface Deps {
    camera: THREE.PerspectiveCamera;
    cameraRig: Pick<CameraRig, 'mode' | 'targetIndex'>;
    scene: THREE.Scene;
    getBodies: () => CelestialBody[];
}

interface Spot {
    direction: THREE.Vector3;
    /** Point on the surface, in the space of the model. */
    point: THREE.Vector3;
}

const CLOSE_MODES = new Set<CameraMode>(['focusZoom', 'focused']);
const FRONT_LIMIT = 0.12;
const WIRE_GAP = 24;
const CHOSEN_SPOT_RADIUS = 13;

/**
 * Direction from the middle of the planet to a place given in degrees.
 */
export function placeDirection({ lat, lon }: { lat: number; lon: number }) {
    return new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - lat), THREE.MathUtils.degToRad(lon));
}

/**
 * Angle of the turn around the vertical axis that is hidden in a rotation.
 */
function yawOf({ y, w }: THREE.Quaternion) {
    return 2 * Math.atan2(y, w);
}

/**
 * Turn, as seen by the camera, that brings a direction on the planet to the front.
 * The tilt is limited, so the planet never shows its bottom.
 */
export function turnTowards(direction: THREE.Vector3) {
    const tilt = THREE.MathUtils.clamp(Math.asin(direction.y), -0.1, 0.5) * 0.7 + 0.12;
    const yaw = Math.atan2(surface.facing.x, surface.facing.z) - Math.atan2(direction.x, direction.z);
    return new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, yaw, 0));
}

/**
 * The planet seen from close: it turns to the chosen render, and every render has its spot on the surface.
 * The system never stops. The planet keeps its own rotation underneath. After zooming out it only straightens up
 * and spins on from the side that was seen last, together with everything around it.
 * Spots and the line to the panel are elements of ui/planet/RendersPanel.tsx, moved here on every frame.
 */
export function createSurfaceView({ camera, cameraRig, scene, getBodies }: Deps) {
    const light = new THREE.DirectionalLight(0xffffff, 0);
    scene.add(light, light.target);
    const raycaster = new THREE.Raycaster();
    const center = new THREE.Vector3();
    const point = new THREE.Vector3();
    const outward = new THREE.Vector3();
    const toCamera = new THREE.Vector3();
    const parentTurn = new THREE.Quaternion();
    const spots = new Map<string, Spot[]>();
    const turned = new THREE.Quaternion();
    const handStep = new THREE.Quaternion();
    /** Rotation of the planet when the camera started to come close. */
    const startRotation = new THREE.Quaternion();
    /** Rotation of the planet that keeps it as `turned` for the camera. */
    const shown = new THREE.Quaternion();
    const companionTurn = new THREE.Quaternion();
    /** Rotation of the planet and of the things around it from which they turn to the camera, or to which they go back. */
    const base = new THREE.Quaternion();
    const companionBase = new THREE.Quaternion();
    const companionStart = new THREE.Quaternion();
    const upright = new THREE.Quaternion();
    const ownRotation = new THREE.Euler();
    let renderIndex = 0;
    let isTurnedByHand = false;
    let amount = 0;
    let wasClose = false;
    let held: CelestialBody | null = null;

    /**
     * Finds the surface under every render of the planet. Models are not round, so it has to look for it.
     */
    function findSpots(body: CelestialBody) {
        const known = spots.get(body.id);
        if (known) return known;
        body.mesh.updateWorldMatrix(true, true);
        body.worldCenter(center);
        const found = (bodyInfo[body.id].images ?? []).map((name) => {
            const direction = placeDirection(renderPlaces[name]);
            outward.copy(direction).transformDirection(body.mesh.matrixWorld);
            raycaster.set(point.copy(center).addScaledVector(outward, body.radius * 1.05), toCamera.copy(outward).negate());
            const hit = raycaster.intersectObject(body.mesh, true)[0]?.point ?? center.clone().addScaledVector(outward, body.radius);
            return { direction, point: body.mesh.worldToLocal(hit) };
        });
        spots.set(body.id, found);
        return found;
    }

    /**
     * Rotation in which the chosen render faces the camera, as the camera sees it.
     */
    function goalFor(body: CelestialBody) {
        return turnTowards(findSpots(body)[renderIndex]?.direction ?? placeDirection({ lat: 15, lon: 0 }));
    }

    /**
     * Moves the spots to their places on the screen and draws the line from the chosen one to its layer in the panel.
     * Without the layer, when the panel shows the ISS, there are only the spots.
     */
    function placeSpots(body: CelestialBody) {
        const elements = document.getElementById('renderSpots')?.children;
        const layer = document.querySelector('[data-render-layer][aria-current]');
        if (!elements) return;
        body.mesh.updateWorldMatrix(true, false);
        body.worldCenter(center);
        const target = layer?.getBoundingClientRect();
        const edge = layer?.closest('ol')!.getBoundingClientRect().left ?? 0;
        const end = target ? target.top + target.height / 2 : 0;
        let wire = '';

        findSpots(body).forEach((spot, i) => {
            const element = elements[i] as HTMLElement | undefined;
            if (!element) return;
            body.mesh.localToWorld(point.copy(spot.point));
            const isFront = outward.subVectors(point, center).normalize().dot(toCamera.subVectors(camera.position, point).normalize()) > FRONT_LIMIT;
            point.project(camera);
            const x = ((point.x + 1) / 2) * viewportSize().width;
            const y = ((1 - point.y) / 2) * viewportSize().height;
            element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
            element.style.visibility = isFront ? 'visible' : 'hidden';
            if (i !== renderIndex || !isFront) return;
            wire = `M${x + CHOSEN_SPOT_RADIUS} ${y}H${edge - WIRE_GAP}V${end}H${edge + WIRE_GAP}`;
        });
        document.getElementById('renderWire')?.setAttribute('d', wire);
    }

    /**
     * Turns the things around the planet as much as the planet has turned since the camera started to come close.
     */
    function turnCompanions(body: CelestialBody, part: number) {
        companionTurn.copy(startRotation).invert().premultiply(shown).multiply(companionStart);
        for (const companion of body.companions) companion.quaternion.slerpQuaternions(companionBase, companionTurn, part);
    }

    /**
     * Before zooming out: moves the planet's own spin to the side that is seen now, and leaves the things around it
     * where they are, so nothing has to turn all the way back.
     */
    function settle({ mesh, companions }: CelestialBody, part: number) {
        const { rotation } = mesh;
        const [toOwnX, toOwnZ] = [new THREE.Euler(-rotation.x, 0, 0), new THREE.Euler(0, 0, -rotation.z)].map((euler) => new THREE.Quaternion().setFromEuler(euler));
        upright.slerpQuaternions(base, shown, part).premultiply(toOwnX).multiply(toOwnZ);
        rotation.y = yawOf(upright);
        if (companions[0]) companionBase.setFromAxisAngle(mesh.up, yawOf(companions[0].quaternion));
    }

    return {
        /** Chooses the render to which the planet turns. */
        showRender(index: number) {
            renderIndex = index;
            isTurnedByHand = false;
        },

        /** Turns the planet by hand, in radians as seen on the screen. It stays like that until a render is chosen. */
        rotate(right: number, down: number) {
            const angle = Math.hypot(right, down);
            if (!held || angle === 0) return;
            isTurnedByHand = true;
            handStep.setFromAxisAngle(outward.set(down / angle, right / angle, 0), angle);
            turned.premultiply(handStep);
        },

        /** Gives the planet its own rotation back; call before the planets move. */
        release() {
            held?.mesh.rotation.copy(ownRotation);
        },

        /** One frame; call after the planets and the camera have moved. */
        update(dt: number) {
            const isClose = CLOSE_MODES.has(cameraRig.mode);
            const body = held ?? getBodies()[cameraRig.targetIndex];
            if (!body || (!isClose && !held)) return;

            const isStill = isMotionReduced();
            const step = isStill ? 1 : dt / surface.turnDuration;
            const goal = goalFor(body);
            if (!held) isTurnedByHand = false;
            if (held && !isTurnedByHand) turned.slerp(goal, isStill ? 1 : 1 - Math.exp(-surface.turnSpeed * dt));
            if (!held) {
                turned.copy(goal);
                startRotation.copy(body.mesh.quaternion);
                companionStart.identity();
                if (body.companions[0]) companionStart.copy(body.companions[0].quaternion);
                companionBase.copy(companionStart);
            }
            shown.copy(body.mesh.parent!.getWorldQuaternion(parentTurn).invert()).multiply(camera.quaternion).multiply(turned);
            if (wasClose && !isClose) settle(body, THREE.MathUtils.smoothstep(amount, 0, 1));
            if (!isClose || !wasClose) base.copy(body.mesh.quaternion);
            wasClose = isClose;
            amount = THREE.MathUtils.clamp(amount + (isClose ? step : -step), 0, 1);
            light.intensity = surface.light * amount;
            held = amount > 0 ? body : null;
            const part = THREE.MathUtils.smoothstep(amount, 0, 1);
            turnCompanions(body, part);
            if (!held) return;

            ownRotation.copy(body.mesh.rotation);
            body.mesh.quaternion.slerpQuaternions(base, shown, part);
            light.target.position.copy(body.worldCenter(center));
            light.position.set(-0.5, 0.7, 1).applyQuaternion(camera.quaternion).add(center);
            if (cameraRig.mode === 'focused') placeSpots(body);
        },
    };
}
