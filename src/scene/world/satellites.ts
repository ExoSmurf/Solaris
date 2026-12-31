import * as THREE from 'three';
import type { SurveyConfig } from '../../config/surveys.ts';
import { randomFrom } from '../math.ts';
import { createCrew } from './crew.ts';
import type { Spacecraft } from './spacecraft.ts';

/** Size of the station compared with a satellite. */
const STATION_SIZE = 1.1;
/** The station flies a bit further than the satellites, in radii of the planet, and slower. */
const STATION_GAP = 0.2;
const STATION_SPEED = 0.04;
/** Width of the beam at the ground, compared with the size of the satellite; never thinner than one block of the planet. */
const BEAM_WIDTH = { part: 0.28, min: 0.06 };
const BEAM_COLOR = 0x7a35ff;
/** The beam goes this far under the surface, so uneven ground never shows its end. */
const BEAM_DEPTH = 0.2;
/** How fast the length of the beam follows the ground. */
const BEAM_FOLLOW = 5;
/** Where the lens is in the model, so the beam starts in front of it. */
const LENS = 0.09;

const BEAM_VERTEX = `
varying vec2 vPlace;
void main() {
    vPlace = uv;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}
`;

/** Weak inside, brighter on the four edges, with a wide band that slowly moves down. Fades out at the ground. */
const BEAM_FRAGMENT = `
uniform vec3 color;
uniform float glow;
uniform float time;
varying vec2 vPlace;
void main() {
    float down = 1.0 - vPlace.y;
    float side = abs(fract(vPlace.x * 4.0) - 0.5) * 2.0;
    float edge = smoothstep(0.93, 1.0, side);
    float band = smoothstep(0.75, 1.0, fract(down * 2.0 - time * 0.35));
    float light = mix(0.1, 0.04, down) + edge * 0.16 + band * 0.07;
    light *= 1.0 - smoothstep(0.75, 1.0, down);
    gl_FragColor = vec4(color, light * glow);
}
`;

/**
 * Satellites that fly around a planet and light it with their beams. Distances are in radii of the planet.
 * They work in shifts: from time to time one flies back to the station, and another one leaves it.
 * @param satelliteSize - size of a satellite, in radii of the planet
 * @param ground - points on the surface of the planet, in its own space
 * @param spacecraft - models from the file, for the satellites and the station
 */
export function createSatellites({ count, near, far, reach, station: stationName }: SurveyConfig['satellites'], satelliteSize: number, ground: THREE.Vector3[], spacecraft: Spacecraft) {
    const beam = THREE.MathUtils.clamp(satelliteSize * BEAM_WIDTH.part, BEAM_WIDTH.min, reach);
    const lens = LENS * satelliteSize;
    const stationSize = STATION_SIZE * satelliteSize;
    const models = spacecraft.readAll('satellite').map((model) => model.scale(satelliteSize, satelliteSize, satelliteSize));
    const crew = createCrew(count, models.length);
    const metal = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x14121c });
    const uniforms = { color: { value: new THREE.Color(BEAM_COLOR) }, glow: { value: 1 }, time: { value: 0 } };
    const satellites = Array.from({ length: count }, (_, i) => ({
        radius: THREE.MathUtils.lerp(near, far, count > 1 ? i / (count - 1) : 0),
        plane: new THREE.Quaternion().setFromEuler(
            new THREE.Euler(0.2 + randomFrom(count + i) * 0.5, (i / count) * Math.PI + randomFrom(count + i + 9) * 0.5, 0, 'YXZ'),
        ),
        speed: (0.13 + randomFrom(count + i + 20) * 0.09) * (i % 2 ? -1 : 1),
        phase: i * 2.4 + count,
        /** From the middle of the planet to the satellite, in the space of the planet. */
        direction: new THREE.Vector3(),
        groundHeight: 1,
        /** Width of the beam now; zero on the way to and from the station. */
        width: beam,
        body: new THREE.Mesh(models[i], metal),
    }));
    const station = new THREE.Mesh(spacecraft.read(stationName).scale(stationSize, stationSize, stationSize), metal);
    const stationPlane = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.35, count, 0.15));
    const beams = new THREE.InstancedMesh(
        new THREE.ConeGeometry(1, 1, 4, 1, true).translate(0, -0.5, 0).rotateX(-Math.PI / 2).rotateZ(Math.PI / 4),
        new THREE.ShaderMaterial({
            vertexShader: BEAM_VERTEX,
            fragmentShader: BEAM_FRAGMENT,
            uniforms,
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending,
        }),
        count,
    );
    beams.frustumCulled = false;
    beams.renderOrder = 1;
    const object = new THREE.Group();
    object.add(...satellites.map(({ body }) => body), beams, station);

    const matrix = new THREE.Matrix4();
    const size = new THREE.Vector3();
    const inward = new THREE.Vector3();
    const forward = new THREE.Vector3(0, 0, 1);
    const aside = new THREE.Vector3();
    const stationDirection = new THREE.Vector3();
    const arc = new THREE.Quaternion();
    const still = new THREE.Quaternion();
    const heading = new THREE.Quaternion();

    /**
     * Puts the satellite between the station and its place above the planet. It flies around the planet, never through it.
     */
    function fly(body: THREE.Mesh, place: THREE.Vector3, radius: number, out: number, isLeaving: boolean) {
        const way = THREE.MathUtils.smootherstep(out, 0, 1);
        arc.setFromUnitVectors(stationDirection, place);
        body.position.copy(stationDirection).applyQuaternion(still.identity().slerp(arc, way))
            .multiplyScalar(THREE.MathUtils.lerp(station.position.length(), radius, way));
        body.quaternion.setFromUnitVectors(forward, inward.copy(body.position).normalize().negate());
        if (out === 1) return;
        inward.crossVectors(stationDirection, place).cross(body.position).normalize().multiplyScalar(isLeaving ? 1 : -1);
        heading.setFromUnitVectors(forward, inward);
        body.quaternion.slerp(heading, Math.sin(Math.PI * way));
    }

    const isUnder = (point: THREE.Vector3, direction: THREE.Vector3, width: number) => {
        const along = point.dot(direction);
        return along > 0.05 && aside.copy(point).addScaledVector(direction, -along).length() < width;
    };

    /**
     * Height of the ground under a satellite: the highest point inside its beam.
     */
    function heightUnder(direction: THREE.Vector3) {
        return ground.reduce((height, point) => (isUnder(point, direction, reach) ? Math.max(height, point.dot(direction)) : height), 0);
    }

    return {
        object,
        station,

        /** For each satellite: the direction from the middle of the planet, and the width of its beam. */
        lights: satellites.map(() => new THREE.Vector4(0, 0, 0, beam)),

        /**
         * Moves the satellites to where they are after this many seconds.
         * @param toPlanet - from the space of the satellites to the space of the planet
         */
        move(time: number, dt: number, toPlanet: THREE.Matrix4) {
            uniforms.time.value = time;
            crew.step(dt);
            const stationAngle = count + time * STATION_SPEED;
            stationDirection.set(Math.cos(stationAngle), 0, Math.sin(stationAngle)).applyQuaternion(stationPlane);
            station.position.copy(stationDirection).multiplyScalar(far + STATION_GAP);
            station.rotation.set(0.3, time * 0.1, 0);
            satellites.forEach((satellite, i) => {
                const { radius, plane, speed, phase, direction, body } = satellite;
                const angle = phase + time * speed;
                direction.set(Math.cos(angle), 0, Math.sin(angle)).applyQuaternion(plane);
                const { model, phase: work, out } = crew.shifts[i];
                body.geometry = models[model];
                body.visible = out > 0;
                fly(body, direction, radius, out, work === 'launch');
                const power = THREE.MathUtils.smoothstep(out, 0.9, 1);
                satellite.width = beam * power;

                direction.transformDirection(toPlanet);
                this.lights[i].set(direction.x, direction.y, direction.z, satellite.width);
                satellite.groundHeight += (heightUnder(direction) - satellite.groundHeight) * (1 - Math.exp(-BEAM_FOLLOW * dt));
                const length = (radius - lens - Math.max(0, satellite.groundHeight - BEAM_DEPTH)) * power;
                aside.copy(body.position).setLength(body.position.length() - lens);
                beams.setMatrixAt(i, matrix.compose(aside, body.quaternion, size.set(satellite.width, satellite.width, length)));
            });
            beams.instanceMatrix.needsUpdate = true;
        },

        /** Makes the beams weaker, from 1 to 0. */
        setGlow(glow: number) {
            uniforms.glow.value = glow;
        },

        /** Whether any working satellite maps this point of the planet now. It maps a bit more than its beam lights. */
        covers(point: THREE.Vector3) {
            return satellites.some(({ direction, width }) => width > 0 && isUnder(point, direction, reach));
        },

        /** Frees the GPU memory. */
        dispose() {
            for (const model of models) model.dispose();
            station.geometry.dispose();
            metal.dispose();
            beams.geometry.dispose();
            beams.material.dispose();
            beams.dispose();
        },
    };
}
