import * as THREE from 'three';
import { MeshSurfaceSampler } from 'three/examples/jsm/math/MeshSurfaceSampler.js';
import { randomFrom } from '../math.ts';

export interface Voxel {
    /** Middle of the block. The longest side of the model goes from -1 to 1. */
    home: THREE.Vector3;
    color: THREE.Color;
}

/** The method exists in Three.js, but it is missing from its types. */
type SeededSampler = MeshSurfaceSampler & { setRandomGenerator: (random: () => number) => MeshSurfaceSampler };

/** Points checked on every mesh for one block of its side squared. Enough to hit every block, with none to waste. */
const SAMPLES_PER_BLOCK = 30;
const MAX_SAMPLES = 30000;
const OPAQUE = 128;

/**
 * Reads colors from the texture of a model, by the texture coordinates. Transparent places give null.
 */
function createColorReader(texture: THREE.Texture | null) {
    const image = texture?.image as CanvasImageSource & { width: number; height: number } | undefined;
    const context = image && Object.assign(document.createElement('canvas'), { width: image.width, height: image.height }).getContext('2d');
    if (!context) return () => new THREE.Color(0x808080);
    const { width, height } = image;
    context.drawImage(image, 0, 0);
    const { data } = context.getImageData(0, 0, width, height);
    const pixel = (value: number, count: number) => Math.min(count - 1, Math.floor((value - Math.floor(value)) * count));

    return ({ x, y }: THREE.Vector2) => {
        const at = 4 * (pixel(y, height) * width + pixel(x, width));
        if (data[at + 3] < OPAQUE) return null;
        return new THREE.Color().setRGB(data[at] / 255, data[at + 1] / 255, data[at + 2] / 255, THREE.SRGBColorSpace);
    };
}

/**
 * Box around the meshes of a model, in the space of that model.
 */
export function modelBounds(root: THREE.Object3D) {
    root.updateWorldMatrix(true, true);
    const toRoot = root.matrixWorld.clone().invert();
    const bounds = new THREE.Box3();
    root.traverse((node) => {
        const { isMesh, geometry, matrixWorld } = node as THREE.Mesh;
        if (!isMesh) return;
        geometry.computeBoundingBox();
        bounds.union(geometry.boundingBox!.clone().applyMatrix4(matrixWorld).applyMatrix4(toRoot));
    });
    const size = bounds.getSize(new THREE.Vector3());
    return { center: bounds.getCenter(new THREE.Vector3()), scale: Math.max(size.x, size.y, size.z) / 2 };
}

/**
 * Turns the surface of a model into blocks with colors from its texture.
 * @param detail - number of blocks along the longest side
 */
export function voxelize(root: THREE.Object3D, detail: number) {
    const { center, scale } = modelBounds(root);
    const toRoot = root.matrixWorld.clone().invert();
    const cell = 2 / detail;
    const voxels = new Map<number, Voxel>();
    const samples = Math.min(MAX_SAMPLES, SAMPLES_PER_BLOCK * detail ** 2);
    const span = 2 * detail;
    const point = new THREE.Vector3();
    const normal = new THREE.Vector3();
    const uv = new THREE.Vector2();

    root.traverse((node) => {
        const mesh = node as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
        if (!mesh.isMesh) return;
        const colorAt = createColorReader(mesh.material.map);
        const place = toRoot.clone().multiply(mesh.matrixWorld);
        let seed = 0;
        const sampler = (new MeshSurfaceSampler(mesh) as SeededSampler).setRandomGenerator(() => randomFrom(seed += 1)).build();
        for (let i = 0; i < samples; i++) {
            sampler.sample(point, normal, undefined, uv);
            point.addScaledVector(normal, -0.001).applyMatrix4(place).sub(center).divideScalar(scale * cell).floor();
            const key = ((point.x + detail) * span + point.y + detail) * span + point.z + detail;
            const color = voxels.has(key) ? null : colorAt(uv);
            if (color) voxels.set(key, { home: point.clone().addScalar(0.5).multiplyScalar(cell), color });
        }
    });
    return { voxels: [...voxels.values()], cell };
}
