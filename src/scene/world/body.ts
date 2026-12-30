import * as THREE from 'three';
import { isMoon } from '../../config/systems.ts';
import type { Axes, BodyConfig, Wobble } from '../../config/systems.ts';
import { advance } from './motion.ts';

const MAP_KEYS = ['map', 'lightMap', 'bumpMap', 'normalMap', 'aoMap', 'emissiveMap', 'specularMap'] as const;

/**
 * Measures the sphere around a model (with the scale of the model): radius and center in the local space of the model.
 * The center is sometimes moved from the origin of the model (this is how some of the models are built).
 * Called before other bodies (moons) are attached, so they are not counted.
 * @param mesh - model of the body
 * @returns radius in world units (0 for an empty model)
 */
function measureBounds(mesh: THREE.Object3D) {
    mesh.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(mesh);
    if (box.isEmpty()) return { radius: 0, localCenter: new THREE.Vector3() };
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    return { radius: sphere.radius, localCenter: mesh.worldToLocal(sphere.center.clone()) };
}

/**
 * One celestial body in the scene: a model (mesh) and an optional pivot that it circles around.
 */
export class CelestialBody {
    readonly id: string;
    readonly isMoon: boolean;
    readonly spin: number;
    readonly meshOffset: Axes;
    readonly mesh: THREE.Object3D;
    readonly wobble: Wobble | null;
    wobbleDown: boolean;
    readonly radius: number;
    readonly localCenter: THREE.Vector3;
    readonly room: number;
    readonly pivot: THREE.Object3D | null;
    readonly orbitSpeed: number = 0;
    readonly pivotOffset: Axes = {};
    /** Things around the planet that are not a part of its model, like satellites. They turn with it when it is turned by hand. */
    readonly companions: THREE.Object3D[] = [];

    /**
     * @param config - entry of the body from config/systems.ts (id, position, spin, orbit, scale, wobble, showInBar)
     * @param mesh - the loaded model (gltf.scene)
     */
    constructor(config: BodyConfig, mesh: THREE.Object3D) {
        this.id = config.id;
        this.isMoon = isMoon(config);
        this.spin = config.spin;
        this.meshOffset = config.position ?? {};
        this.mesh = mesh;
        this.wobble = config.wobble ?? null;
        this.wobbleDown = false;
        this.room = config.room ?? 1;

        if (config.scale !== undefined) mesh.scale.setScalar(config.scale);
        const bounds = measureBounds(mesh);
        this.radius = bounds.radius;
        this.localCenter = bounds.localCenter;

        this.pivot = null;
        if (config.orbit) {
            this.pivot = new THREE.Object3D();
            this.pivot.add(mesh);
            this.orbitSpeed = config.orbit.speed;
            this.pivotOffset = config.orbit.position ?? {};
        }
    }

    /**
     * Middle of the visible model in the world (includes rotation, orbit and the offset of the model from its origin).
     * @param target - vector to write the result to
     * @returns target
     */
    worldCenter(target: THREE.Vector3) {
        return this.mesh.localToWorld(target.copy(this.localCenter));
    }

    /**
     * The object that we add to the scene or to the parent.
     * @returns the pivot if the body circles on an orbit; otherwise the mesh itself
     */
    get object(): THREE.Object3D {
        return this.pivot ?? this.mesh;
    }

    /**
     * Moves the body by one step of the animation (position, rotation, orbit).
     * @param frames - how many 60 FPS frames have passed
     */
    update(frames = 1) {
        advance(this, frames);
    }

    /**
     * Frees the GPU memory: geometries, materials and textures of the model. After this the body cannot be used.
     */
    dispose() {
        this.mesh.traverse((node) => {
            const { isMesh, geometry, material: meshMaterial } = node as THREE.Mesh;
            if (!isMesh) return;
            geometry?.dispose();
            const materials = Array.isArray(meshMaterial) ? meshMaterial : [meshMaterial];
            for (const material of materials) {
                if (!material) continue;
                for (const key of MAP_KEYS) (material as THREE.MeshPhongMaterial)[key]?.dispose();
                material.dispose();
            }
        });
    }
}
