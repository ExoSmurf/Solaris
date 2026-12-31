import * as THREE from 'three';
import { city, cityFlight } from '../../config/city.ts';
import { camera as cameraConfig } from '../../config/settings.ts';
import type { CityBlocks } from './buildCity.ts';
import type { Kitchen } from '../kitchen/createKitchen.ts';
import type { CityModel } from './cityModel.ts';
import { flightAt, glide, soften } from './flightPlan.ts';
import { createStreaks } from './streaks.ts';
import { isMotionReduced } from '../../lib/reducedMotion.ts';
import { viewportSize } from '../../lib/viewport.ts';

export type CityVisit = ReturnType<typeof createCityVisit>;

interface Deps {
    camera: THREE.PerspectiveCamera;
    scene: THREE.Scene;
    starfield: THREE.Object3D;
    /** Whether the camera of the system stands still, so the flight can start. */
    canLeave: () => boolean;
    onChange: () => void;
}

/** The camera at the city sees only this layer: the city, the kitchen, the stars and the streaks. */
export const CITY_LAYER = 1;

/** When the browser blocks workers, only `blocks` fails, so the page works without the city. */
function buildInWorker() {
    let worker: Worker | undefined;
    let cancel = () => {};
    const blocks = new Promise<CityBlocks>((resolve, reject) => {
        worker = new Worker(new URL('./cityWorker.ts', import.meta.url), { type: 'module' });
        worker.onmessage = ({ data }: MessageEvent<CityBlocks>) => resolve(data);
        worker.onerror = (event) => reject(new Error(event.message || 'The city was not built'));
        cancel = () => reject(new Error('The building of the city was stopped'));
    }).finally(() => worker?.terminate());
    return { blocks, cancel };
}

/**
 * The flight to the city behind the commission window. It lies over the usual camera and does not change its state:
 * the pose from the city is set only for the time of one render. That is why the flight can turn back at any moment,
 * and it always ends exactly where it started.
 */
export function createCityVisit({ camera, scene, starfield, canLeave, onChange }: Deps) {
    const streaks = createStreaks();
    const usual = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), fov: camera.fov, view: camera.view };
    const turn = new THREE.Quaternion();
    const turnAngles = new THREE.Euler(0, 0, 0, 'YXZ');
    const middle = new THREE.Vector3();
    const ahead = new THREE.Vector3(...city.view.look).sub(new THREE.Vector3(...city.view.eye)).normalize();
    let model: CityModel | null = null;
    let kitchen: Pick<Kitchen, 'way' | 'update' | 'moveCamera'> | null = null;
    let cancelBuilding = () => {};
    let isOpen = false;
    let step = 0;
    let flight = { value: 0, speed: 0 };
    let building = { value: 0, speed: 0 };
    let seconds = 0;
    let travel = 0;
    let look = flightAt(0);

    streaks.object.layers.enable(CITY_LAYER);
    starfield.layers.enable(CITY_LAYER);
    scene.add(streaks.object);

    const isActive = () => flight.value > 0;

    function moveFlight(dt: number) {
        const target = (isOpen && model) || kitchen?.way ? cityFlight.duration : 0;
        if (isMotionReduced()) return { value: target, speed: 0 };
        return glide(flight, target, dt, { maxSpeed: 1, pull: 3, response: cityFlight.turnBack, snap: 0.05 });
    }

    function setCityPose() {
        const { eye, look: point, shift, fov, swing, swingSpeed } = city.view;
        const angle = isMotionReduced() ? 0 : Math.sin(seconds * swingSpeed) * swing;
        const [x, y, z] = eye;
        camera.position.set(x * Math.cos(angle) + z * Math.sin(angle), y, z * Math.cos(angle) - x * Math.sin(angle)).multiplyScalar(city.scale);
        camera.lookAt(point[0] * city.scale, point[1] * city.scale, point[2] * city.scale);
        const { angle: shakeAngle, speed } = cityFlight.shake;
        const shake = flight.speed > 0 && !isMotionReduced() ? look.shake * shakeAngle : 0;
        camera.rotateX(shake * Math.sin(seconds * speed));
        camera.rotateY(shake * Math.sin(seconds * speed * 0.83 + 1));
        camera.fov = fov;
        camera.layers.set(CITY_LAYER);
        setShift(shift, 0);
    }

    function setLeavingPose() {
        const { up, left } = cityFlight.turn;
        const view = usual.view?.enabled ? usual.view : null;
        camera.quaternion.multiply(turn.setFromEuler(turnAngles.set(up * look.turn, left * look.turn, 0)));
        camera.fov = THREE.MathUtils.lerp(usual.fov, cameraConfig.fov.default, look.turn);
        const shiftX = view ? -view.offsetX / view.fullWidth : 0;
        const shiftY = view ? -view.offsetY / view.fullHeight : 0;
        setShift(THREE.MathUtils.lerp(shiftX, city.view.shift, look.turn), shiftY * (1 - look.turn));
    }

    function setShift(x: number, y: number) {
        camera.setViewOffset(camera.aspect, 1, -x * camera.aspect, -y, camera.aspect, 1);
    }

    /** Puts the marker of the world and the line to the window in the right place. */
    function updateLabel() {
        const label = document.getElementById('cityLabel');
        if (!label) return;
        const shown = look.isAtCity ? (1 - look.shake) * Math.max(0, 1 - (kitchen?.way ?? 0) * 6) : 0;
        label.style.setProperty('--shown', shown.toFixed(3));
        if (shown === 0) return;
        middle.set(...city.world.middle).multiplyScalar(city.scale).project(camera);
        label.style.setProperty('--x', `${((middle.x + 1) / 2) * viewportSize().width}px`);
        label.style.setProperty('--y', `${((1 - middle.y) / 2) * viewportSize().height}px`);
    }

    return {
        /** From 0 to 1: how far the camera has turned away from the system. At 1 the system can stand still. */
        get turn() { return look.turn; },

        /** Whether the camera is on the way or at the city. */
        get active() { return isActive(); },

        /** Light at the edges of the screen during the jump, from 0 to 1. */
        get flash() { return isActive() ? look.flash : 0; },

        /** Starts to build the city in the background. The blocks still have to become a model, which goes to `use`. */
        build() {
            const { blocks, cancel } = buildInWorker();
            cancelBuilding = cancel;
            return blocks;
        },

        /** From now on the flight can go to this city. */
        use(ready: CityModel) {
            model = ready;
            model.root.scale.setScalar(city.scale);
            model.root.traverse((node) => node.layers.set(CITY_LAYER));
        },

        /** Adds the kitchen on the pad. */
        addKitchen(ready: Kitchen) {
            kitchen = ready;
        },

        /** Whether the flight has ended at the city. */
        get isThere() { return flight.value === cityFlight.duration; },

        /** Strength of the glow. It goes out on the way to the kitchen, from 1 to 0, so its end cannot be seen. */
        get glow() { return isActive() ? 1 - soften(kitchen?.way ?? 0) : 1; },

        /** Whether the camera stands at the kitchen, where the light is drawn without the effects. */
        get isAtKitchen() { return isActive() && kitchen?.way === 1; },

        /** Flies to the city and shows this step of the building there; null flies back. */
        show(next: number | null) {
            isOpen = next !== null;
            if (next !== null) step = next;
        },

        /** Starts the flight at the moment when the stars turn into streaks, without the camera turning away from the system. */
        startAtStreaks() {
            isOpen = true;
            flight = { value: cityFlight.streakStart, speed: 1 };
            look = flightAt(flight.value);
            onChange();
        },

        /** Moves the flight and the building of the world by one frame. */
        update(dt: number) {
            if (!isActive() && !(isOpen && model && canLeave())) {
                if (look.turn > 0) look = flightAt(0);
                return;
            }
            const wasActive = isActive();
            if (!wasActive) building = { value: step, speed: 0 };
            flight = moveFlight(dt);
            look = flightAt(flight.value);
            seconds += dt;
            travel += flight.speed * cityFlight.streaks.speed * dt;
            if (isMotionReduced()) building = { value: step, speed: 0 };
            else building = glide(building, step, dt, { maxSpeed: 1 / city.world.buildDuration, pull: 4, response: 6, snap: 0.004 });
            if (model) {
                model.root.visible = look.isAtCity;
                model.root.position.copy(ahead).multiplyScalar(cityFlight.distance * look.away);
                if (look.isAtCity) {
                    model.update(seconds, THREE.MathUtils.clamp(building.value, 0, 2));
                    kitchen?.update(dt, seconds);
                }
            }
            if (!isActive()) updateLabel();
            if (wasActive !== isActive()) onChange();
        },

        /** Moves the camera to its place on the flight, only for one render. `restore` puts it back. */
        apply() {
            if (!isActive()) return;
            usual.position.copy(camera.position);
            usual.quaternion.copy(camera.quaternion);
            usual.fov = camera.fov;
            usual.view = camera.view && { ...camera.view };
            if (look.isAtCity) {
                setCityPose();
                kitchen?.moveCamera(camera);
            } else {
                setLeavingPose();
            }
            camera.fov += look.streak * cityFlight.fovGrowth;
            camera.updateProjectionMatrix();
            camera.updateMatrixWorld();
            streaks.update(look.streak, travel, camera);
            updateLabel();
        },

        /** Puts the usual camera back after the render. */
        restore() {
            if (!isActive()) return;
            camera.position.copy(usual.position);
            camera.quaternion.copy(usual.quaternion);
            camera.fov = usual.fov;
            camera.view = usual.view;
            camera.near = cameraConfig.clip.near;
            camera.layers.set(0);
            camera.updateProjectionMatrix();
            camera.updateMatrixWorld();
            streaks.object.visible = false;
        },

        /** Stops the building that is still going on. */
        cancel() {
            cancelBuilding();
        },

        /** Frees the GPU memory. */
        dispose() {
            streaks.dispose();
            model?.dispose();
        },
    };
}
