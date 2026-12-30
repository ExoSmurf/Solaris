import * as THREE from 'three';
import { isMoon } from '../../config/systems.ts';
import type { Axes, BodyConfig, Wobble } from '../../config/systems.ts';
import { advance } from './motion.ts';

const MAP_KEYS = ['map', 'lightMap', 'bumpMap', 'normalMap', 'aoMap', 'emissiveMap', 'specularMap'] as const;

/**
 * Mierzy kulę otaczającą model (ze skalą modelu): promień i środek w układzie lokalnym modelu.
 * Środek bywa przesunięty względem punktu zaczepienia modelu (tak jest zbudowana część modeli).
 * Wywoływane przed podpięciem innych ciał (księżyców), żeby ich nie liczyć.
 * @param mesh - model ciała
 * @returns promień w jednostkach świata (0 dla pustego modelu)
 */
function measureBounds(mesh: THREE.Object3D) {
    mesh.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(mesh);
    if (box.isEmpty()) return { radius: 0, localCenter: new THREE.Vector3() };
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    return { radius: sphere.radius, localCenter: mesh.worldToLocal(sphere.center.clone()) };
}

/**
 * Jedno ciało niebieskie w scenie: model (mesh) i opcjonalny pivot, wokół którego krąży.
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
     * @param config - wpis ciała z config/systems.ts (id, position, spin, orbit, scale, wobble, showInBar)
     * @param mesh - załadowany model (gltf.scene)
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
     * Środek widocznego modelu w świecie (uwzględnia obrót, orbitę i przesunięcie modelu względem punktu zaczepienia).
     * @param target - wektor, do którego zapisać wynik
     * @returns target
     */
    worldCenter(target: THREE.Vector3) {
        return this.mesh.localToWorld(target.copy(this.localCenter));
    }

    /**
     * Obiekt, który dodajemy do sceny lub do rodzica.
     * @returns pivot, jeśli ciało krąży po orbicie; w przeciwnym razie sam mesh
     */
    get object(): THREE.Object3D {
        return this.pivot ?? this.mesh;
    }

    /**
     * Przesuwa ciało o jeden krok animacji (pozycja, obrót, orbita).
     * @param frames - ile klatek 60 FPS minęło
     */
    update(frames = 1) {
        advance(this, frames);
    }

    /**
     * Zwalnia pamięć GPU: geometrie, materiały i tekstury modelu. Po tym ciała nie da się już użyć.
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
