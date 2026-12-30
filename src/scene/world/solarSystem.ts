import type { Mesh, MeshStandardMaterial, Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as THREE from 'three';
import { bodyInfo } from '../../config/info.ts';
import { surveys as surveyConfigs } from '../../config/surveys.ts';
import type { SystemConfig } from '../../config/systems.ts';
import { CelestialBody } from './body.ts';
import { createDebris } from './debris.ts';
import { applyWobbles } from './motion.ts';
import { createSurvey } from './survey.ts';

export type ShadowMode = 'cast' | 'both' | 'none';

const gltfLoader = new GLTFLoader();

/**
 * Ładuje model GLTF.
 * @param url - ścieżka do pliku .gltf (np. z config/systems.ts)
 * @param loader - loader do użycia; domyślnie wspólny GLTFLoader (w testach można podać atrapę)
 * @returns korzeń załadowanej sceny modelu
 */
export async function loadModel(url: string, loader: Pick<GLTFLoader, 'loadAsync'> = gltfLoader): Promise<Object3D> {
    const gltf = await loader.loadAsync(url);
    return gltf.scene;
}

/**
 * Ustawia cienie na wszystkich meshach modelu i wyłącza anizotropię tekstur.
 * @param root - model, po którym przechodzimy (traverse)
 * @param mode - 'cast': tylko rzuca cień; 'both': rzuca i przyjmuje;
 *   'none': ani nie rzuca, ani nie przyjmuje (np. ciało ze światłem w środku, które inaczej by je zasłoniło)
 */
export function prepareShadows(root: Object3D, mode: ShadowMode) {
    root.traverse((node) => {
        if (!(node as Mesh).isMesh) return;
        node.castShadow = mode !== 'none';
        node.receiveShadow = mode === 'both';
        const material = (node as Mesh).material as MeshStandardMaterial | undefined;
        if (material?.map) material.map.anisotropy = 0;
    });
}

/** A mesh this thin, compared with its width, is a flat ring. */
const FLAT = 0.001;
const DEPTH_STEP = 4;

/**
 * Stops surfaces that share one plane from flickering through each other.
 * Every mesh gets its own small depth offset, and flat rings show only the side that faces the camera.
 */
export function separateSurfaces(root: Object3D) {
    const size = new THREE.Vector3();
    let order = 0;
    root.traverse((node) => {
        const mesh = node as Mesh<THREE.BufferGeometry, THREE.Material>;
        if (!mesh.isMesh) return;
        mesh.geometry.computeBoundingBox();
        mesh.geometry.boundingBox!.getSize(size);
        const isFlat = Math.min(size.x, size.y, size.z) < FLAT * Math.max(size.x, size.y, size.z);

        const material = mesh.material.clone();
        material.polygonOffset = true;
        material.polygonOffsetUnits = -DEPTH_STEP * order;
        if (isFlat) material.side = THREE.FrontSide;
        mesh.material = material;
        order += 1;
    });
}

interface Options {
    scene: THREE.Scene;
    load?: (url: string) => Promise<THREE.Object3D>;
    onBodyLoaded?: (id: string) => void;
}

/**
 * Ładuje cały układ (wszystkie modele równolegle), buduje ciała, podpina dzieci pod rodziców i dodaje układ do sceny.
 * Jeśli któryś model się nie załaduje, nic nie trafia do sceny, a Promise kończy się błędem.
 * @param config - układ z config/systems.ts (np. systems.sun)
 * @param options - scena docelowa i opcjonalny loader (do testów)
 * @returns
 *   root: grupa z całym układem; bodies: ciała w kolejności z configu; byId: ciała po id;
 *   surveys: mapowanie planet bez zdjęć, przesuwane osobno, po obrocie oglądanej planety;
 *   update(frames = 1): przesuwa każde ciało o `frames` klatek 60 FPS i wykonuje kołysanie (wobble);
 *   unload(): usuwa układ ze sceny i zwalnia pamięć
 */
export async function loadSolarSystem(config: SystemConfig, { scene, load = loadModel, onBodyLoaded }: Options) {
    const root = new THREE.Group();
    const meshes = await Promise.all(config.bodies.map(async (body) => {
        const mesh = await load(body.model);
        onBodyLoaded?.(body.id);
        return mesh;
    }));

    const bodies = config.bodies.map((cfg, i) => {
        separateSurfaces(meshes[i]);
        prepareShadows(meshes[i], cfg.shadow ?? 'both');
        return new CelestialBody(cfg, meshes[i]);
    });
    const byId = new Map(bodies.map((body) => [body.id, body]));

    config.bodies.forEach((cfg, i) => {
        const parent = cfg.parent !== undefined ? byId.get(cfg.parent)!.mesh : root;
        parent.add(bodies[i].object);
    });

    const debris = await Promise.all(config.bodies.filter((cfg) => cfg.debris).map(async (cfg) => {
        const { object, radius, companions } = byId.get(cfg.id)!;
        const rocks = createDebris(await load(cfg.debris!.model), cfg.debris!, radius);
        const { x = 0, y = 0, z = 0 } = cfg.position ?? {};
        rocks.object.position.set(x, y, z);
        object.add(rocks.object);
        companions.push(rocks.object);
        return rocks;
    }));

    const surveys = bodies
        .filter(({ id }) => surveyConfigs[id] && !bodyInfo[id].images?.length)
        .map((body) => createSurvey(body, surveyConfigs[body.id], config.satelliteSize));

    scene.add(root);

    return {
        root,
        bodies,
        byId,
        surveys,
        update(frames = 1) {
            for (const body of bodies) body.update(frames);
            applyWobbles(bodies, frames);
            for (const rocks of debris) rocks.update(frames);
        },
        unload() {
            scene.remove(root);
            for (const body of bodies) body.dispose();
            for (const rocks of debris) rocks.dispose();
            for (const survey of surveys) survey.dispose();
        },
    };
}
