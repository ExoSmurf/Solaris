import * as THREE from 'three';
import { brushes, journey, plate } from '../../config/kitchen.ts';
import { toRgb } from './blocks.ts';
import { createCubes } from './drops.ts';
import { HALF, SIZE, columnOf, hash, rowOf } from './ground.ts';
import type { Ground } from './ground.ts';

const METAL = ['#3a3f4f', '#59607a', '#8332ed'].map(toRgb);
const LAMP = toRgb('#d9bcff');
const LAMPS = 24;
const RING_PARTS = 96;

/**
 * Sun and sky over the plate. They shine only on the kitchen, because the city has its light in the colors of the blocks.
 * @param scale - size of one block of the plate in the scene
 */
export function createLights(scale: number) {
    const { detail } = plate;
    const group = new THREE.Group();
    const sky = new THREE.HemisphereLight('#cfe0ff', '#4a3a55', 1.45);
    /** The direction of the sky is counted from the middle of the scene, so it has to be very high. */
    sky.position.set(0, 1e6, 0);
    const sun = new THREE.DirectionalLight('#fff0d8', 2.7);
    const from = new THREE.Vector3(-170, 190, 90).multiplyScalar(detail);
    sun.position.copy(from);
    sun.castShadow = true;
    sun.shadow.mapSize.set(4096, 4096);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.25 * scale;
    const reach = detail * scale;
    Object.assign(sun.shadow.camera, { left: -125 * reach, right: 125 * reach, top: 145 * reach, bottom: -125 * reach, near: 9 * reach, far: 520 * reach });
    const usual = { sky: sky.intensity, sun: sun.intensity };
    group.add(sky, sun, sun.target);
    return {
        group,

        /** Moves the sun with the world, so its shadows fly with it, and sets its power from 0 to 1. */
        follow(z: number, power: number) {
            sky.intensity = usual.sky * power;
            sun.intensity = usual.sun * power;
            sun.position.z = from.z + z;
            sun.target.position.z = z;
        },

        /** Frees the memory of the shadows. */
        dispose: () => sun.dispose(),
    };
}

/** The dark floor of the plate and its metal rim with lamps. */
export function createPlateModel() {
    const group = new THREE.Group();
    const { radius, detail } = plate;
    const floor = new THREE.Mesh(new THREE.CircleGeometry(radius + 4, RING_PARTS).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#262633' }));
    floor.position.y = -0.05;
    floor.receiveShadow = true;
    const metal = createCubes(30_000, new THREE.MeshLambertMaterial());
    const lamps = createCubes(400, new THREE.MeshBasicMaterial());
    metal.mesh.castShadow = true;
    metal.mesh.receiveShadow = true;
    for (let z = -104; z < 104; z += 1) {
        for (let x = -104; x < 104; x += 1) {
            const far = Math.hypot(x + 0.5, z + 0.5) - radius / detail;
            if (far < -0.6 || far > 7) continue;
            const top = Math.min(8, Math.round(Math.max(0, far) * 2.2) + 2);
            const lampPlace = (Math.atan2(z + 0.5, x + 0.5) * LAMPS) / (2 * Math.PI);
            const isLamp = far > 3 && far < 4.4 && Math.abs(lampPlace - Math.round(lampPlace)) < 0.07;
            const band = far < 1.2 ? 1 : 0;
            const color = METAL[far > 5.4 ? 2 : band];
            for (let y = Math.max(-1, top - 6); y <= top; y += 1) {
                const isLit = isLamp && y === top;
                const cubes = isLit ? lamps : metal;
                cubes.put((x + 0.5) * detail, (y + 0.5) * detail - 0.2, (z + 0.5) * detail, detail, isLit ? LAMP : color, 0.95 + hash(x, y, z) * 0.07);
            }
        }
    }
    metal.flush();
    lamps.flush();
    group.add(floor, metal.mesh, lamps.mesh);
    return group;
}

/** The glowing disc between the hologram and the part that is already real. */
export function createGlow() {
    const material = (color: string) => new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(plate.radius + 2, RING_PARTS).rotateX(-Math.PI / 2), material(journey.glow));
    const edge = new THREE.Mesh(new THREE.RingGeometry(plate.radius - 1, plate.radius + 3, RING_PARTS).rotateX(-Math.PI / 2), material(journey.edge));
    const group = new THREE.Group();
    group.add(disc, edge);
    return {
        group,

        /** Sets the brightness, from 0 to 1. */
        setPower(power: number) {
            group.visible = power > 0;
            disc.material.opacity = 0.22 * power;
            edge.material.opacity = 0.9 * power;
        },
    };
}

/** The ring that lies on the ground and shows what the brush covers. */
export function createBrushRing({ isPlate, surface }: Ground) {
    const geometry = new THREE.BufferGeometry();
    const places = new THREE.BufferAttribute(new Float32Array(RING_PARTS * 6), 3);
    const index: number[] = [];
    for (let k = 0; k < RING_PARTS; k += 1) {
        const a = k * 2;
        const b = ((k + 1) % RING_PARTS) * 2;
        index.push(a, b, a + 1, b, b + 1, a + 1);
    }
    geometry.setAttribute('position', places);
    geometry.setIndex(index);
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: '#c79bff', transparent: true, opacity: 0.85, depthTest: false, side: THREE.DoubleSide }));
    mesh.visible = false;
    const inside = (value: number) => Math.max(0, Math.min(SIZE - 1, value | 0));

    return {
        mesh,

        /** Lays the ring around this cell. */
        lay(cell: number, size: number) {
            for (let k = 0; k < RING_PARTS; k += 1) {
                const angle = (k / RING_PARTS) * 2 * Math.PI;
                for (let edge = 0; edge < 2; edge += 1) {
                    const radius = brushes.radius[size] + edge * 1.6;
                    const x = columnOf(cell) + Math.cos(angle) * radius;
                    const z = rowOf(cell) + Math.sin(angle) * radius;
                    const under = inside(z) * SIZE + inside(x);
                    places.setXYZ(k * 2 + edge, x - HALF + 0.5, (isPlate[under] ? surface(under) : 0) + 1.2, z - HALF + 0.5);
                }
            }
            places.needsUpdate = true;
        },
    };
}
