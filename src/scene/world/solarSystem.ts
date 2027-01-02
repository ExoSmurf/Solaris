import type { Mesh, Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as THREE from 'three';
import { bodyInfo } from '../../config/info.ts';
import { motion } from '../../config/settings.ts';
import { spacecraftModel, surveys as surveyConfigs } from '../../config/surveys.ts';
import type { BodyConfig, SystemConfig } from '../../config/systems.ts';
import { createBreaks } from '../breaks.ts';
import { CelestialBody } from './body.ts';
import { createDebris } from './debris.ts';
import { applyWobbles } from './motion.ts';
import { readSpacecraft } from './spacecraft.ts';
import type { Spacecraft } from './spacecraft.ts';
import { buildStar } from './stars.ts';
import { createSurvey } from './survey.ts';
import { buildTerrain } from './terrain.ts';
import { createVisitor } from './visitor.ts';

const gltfLoader = new GLTFLoader();
let spacecraftFile: Promise<Spacecraft> | null = null;

/**
 * Loads a GLTF model.
 * @param url - path to the .gltf file (e.g. from config/systems.ts)
 * @param loader - loader to use; by default the shared GLTFLoader
 * @returns root of the loaded scene of the model
 */
export async function loadModel(url: string, loader: Pick<GLTFLoader, 'loadAsync'> = gltfLoader): Promise<Object3D> {
    const gltf = await loader.loadAsync(url);
    return gltf.scene;
}

/**
 * Loads the spacecraft file once and gives a reader that makes fresh geometries for every caller.
 * After a failure the next call tries again.
 * @param load - loader to use; by default the shared GLTFLoader (tests can pass their own)
 * @returns reader of the models in the spacecraft file
 */
export function loadSpacecraft(load: (url: string) => Promise<Object3D> = loadModel): Promise<Spacecraft> {
    if (load !== loadModel) return load(spacecraftModel).then(readSpacecraft);
    spacecraftFile ??= loadModel(spacecraftModel).then(readSpacecraft, (error) => {
        spacecraftFile = null;
        throw error;
    });
    return spacecraftFile;
}

/**
 * A box in the size of a body that is built in code. It gives the body its size and place.
 */
function createPlaceholder(size: BodyConfig['size'] = [1, 1, 1]) {
    return new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshBasicMaterial()));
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

        const { onBeforeCompile, customProgramCacheKey } = mesh.material;
        const material = Object.assign(mesh.material.clone(), { onBeforeCompile, customProgramCacheKey });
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
 * Loads a whole system (all models in parallel), builds the bodies with breaks for the page to draw, attaches children to parents and adds the system to the scene.
 * If any model fails to load, nothing gets into the scene and the Promise ends with an error.
 * @param config - system from config/systems.ts (e.g. systems.sun)
 * @param options - target scene and an optional loader (for tests)
 * @returns
 *   root: group with the whole system; bodies: bodies in the order from the config; byId: bodies by id;
 *   surveys: mapping of planets without renders, moved separately, after the watched planet has turned;
 *   update(frames = 1): moves every body by `frames` 60 FPS frames and does the wobble;
 *   unload(): removes the system from the scene and frees the memory
 */
export async function loadSolarSystem(config: SystemConfig, { scene, load = loadModel, onBodyLoaded }: Options) {
    const root = new THREE.Group();
    const meshes = await Promise.all(config.bodies.map(async (body) => {
        const mesh = body.model ? await load(body.model) : createPlaceholder(body.size);
        onBodyLoaded?.(body.id);
        return mesh;
    }));

    const takeBreak = createBreaks();
    const terrains: ReturnType<typeof buildTerrain | typeof buildStar>[] = [];
    const bodies: CelestialBody[] = [];
    for (const [i, cfg] of config.bodies.entries()) {
        await takeBreak();
        terrains.push(buildTerrain(cfg.id, meshes[i]) ?? buildStar(cfg.id, meshes[i]));
        separateSurfaces(meshes[i]);
        bodies.push(new CelestialBody(cfg, meshes[i]));
    }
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

    const unexplored = bodies.filter(({ id }) => surveyConfigs[id] && !bodyInfo[id].images?.length);
    const visited = config.bodies.filter(({ visitor }) => visitor);
    const spacecraft = unexplored.length || visited.length ? await loadSpacecraft(load) : null;
    const visitors = visited.map(({ id, visitor, position }) => {
        const { object, radius, companions } = byId.get(id)!;
        const craft = createVisitor(visitor!, id, radius, spacecraft!);
        craft.object.position.set(position?.x ?? 0, position?.y ?? 0, position?.z ?? 0);
        object.add(craft.object);
        companions.push(craft.object);
        return craft;
    });
    const surveys: ReturnType<typeof createSurvey>[] = [];
    for (const body of unexplored) {
        await takeBreak();
        surveys.push(createSurvey(body, surveyConfigs[body.id], config.satelliteSize, spacecraft!));
    }

    scene.add(root);

    return {
        root,
        bodies,
        byId,
        surveys,
        visitors,
        update(frames = 1) {
            for (const body of bodies) body.update(frames);
            applyWobbles(bodies, frames);
            for (const rocks of debris) rocks.update(frames);
            for (const craft of visitors) craft.update(frames);
            for (const terrain of terrains) terrain?.update(frames / motion.fps);
        },
        unload() {
            scene.remove(root);
            for (const body of bodies) body.dispose();
            for (const rocks of debris) rocks.dispose();
            for (const craft of visitors) craft.dispose();
            for (const survey of surveys) survey.dispose();
        },
    };
}
