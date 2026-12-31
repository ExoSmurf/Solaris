import * as THREE from 'three';
import type { CameraRig } from '../camera/cameraRig.ts';
import type { Point } from '../math.ts';
import type { LoadedSystem } from '../systemLoader.ts';
import { viewportSize } from '../../lib/viewport.ts';

interface Deps {
    camera: THREE.PerspectiveCamera;
    cameraRig: Pick<CameraRig, 'mode' | 'targetIndex'>;
    getSystem: () => LoadedSystem | null;
}

interface Circle extends Point {
    radius: number;
}

/** Half of the spot on the station, with its border. */
const SPOT_RADIUS = 13;
/** Free space between the line and the planet, between its last bend and the panel, and from the corners of the panel. */
const PLANET_GAP = 18;
const PANEL_GAP = 24;
/** The sphere around a planet is bigger than what one sees of it, above all when it has rings. */
const COVERING_PART = 0.5;
/** How fast the line moves to another height. */
const FOLLOW_SPEED = 5;

/**
 * Height at which the line leaves for the panel. It goes straight from a station on the right,
 * and over the planet from any other place.
 */
export function lineHeight(station: Point, planet: Circle) {
    if (station.x > planet.x + planet.radius) return station.y;
    return Math.min(station.y, planet.y - planet.radius - PLANET_GAP);
}

/**
 * Whether the planet covers the station.
 */
export function isBehind(station: Point, planet: Circle, isFurther: boolean) {
    return isFurther && Math.hypot(station.x - planet.x, station.y - planet.y) < planet.radius * COVERING_PART;
}

/**
 * Spot on the station of an unexplored planet or on the ISS, and a line from it to the panel, since the station sends all it knows there.
 * The elements are in ui/planet/, and they are moved here on every frame. The ISS has a spot also when its panel is closed.
 */
export function createStationLine({ camera, cameraRig, getSystem }: Deps) {
    const place = new THREE.Vector3();
    const center = new THREE.Vector3();
    let height: number | null = null;

    /**
     * Circle on the screen around a sphere in the world. Changes `middle`.
     */
    function onScreen(middle: THREE.Vector3, radius: number): Circle {
        const halfView = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.distanceTo(middle);
        middle.project(camera);
        return {
            x: ((middle.x + 1) / 2) * viewportSize().width,
            y: ((1 - middle.y) / 2) * viewportSize().height,
            radius: ((radius / halfView) * viewportSize().height) / 2,
        };
    }

    return {
        /** One frame; call after the station has moved. */
        update(dt: number) {
            const line = document.getElementById('stationLine');
            const spot = document.getElementById('stationSpot');
            const panel = document.getElementById('stationPanel');
            const system = getSystem();
            const body = system?.bodies[cameraRig.targetIndex];
            const survey = system?.surveys.find(({ bodyId }) => bodyId === body?.id);
            const visitor = system?.visitors.find(({ bodyId }) => bodyId === body?.id);
            if (!spot || !body || !(survey || visitor)) {
                height = null;
                return;
            }

            if (survey) survey.findStation(place);
            else visitor!.findPlace(place);
            body.worldCenter(center);
            const isFurther = camera.position.distanceTo(place) > camera.position.distanceTo(center);
            const station = onScreen(place, 0);
            const planet = onScreen(center, body.radius);
            spot.style.transform = `translate(${station.x.toFixed(1)}px, ${station.y.toFixed(1)}px)`;
            const look = isBehind(station, planet, isFurther) ? 'hidden' : 'visible';
            spot.style.visibility = look;
            if (!line || !panel) {
                height = null;
                return;
            }

            const goal = lineHeight(station, planet);
            height = height === null ? goal : THREE.MathUtils.damp(height, goal, FOLLOW_SPEED, dt);

            const { left, top, bottom } = panel.getBoundingClientRect();
            const end = THREE.MathUtils.clamp(height, top + PANEL_GAP, bottom - PANEL_GAP);
            const away = station.y - height;
            const start = Math.abs(away) < SPOT_RADIUS
                ? `M${station.x + SPOT_RADIUS} ${height}`
                : `M${station.x} ${station.y - Math.sign(away) * SPOT_RADIUS}V${height}`;
            line.setAttribute('d', `${start}H${left - PANEL_GAP}V${end}H${left}`);
            line.style.visibility = look;
        },
    };
}
