import * as THREE from 'three';
import { kitchenView, picture, plate } from '../../config/kitchen.ts';
import { CELLS, HALF, columnOf, rowOf } from './ground.ts';
import type { Ground } from './ground.ts';
import type { Trees } from './trees.ts';

interface Caption {
    name: string;
    shape: string;
}

interface Subject {
    renderer: THREE.WebGLRenderer;
    /** The kitchen without the ring, the hologram and other things that do not belong to the world. */
    root: THREE.Object3D;
    /** Camera of the kitchen. The picture shows the world from the same side. */
    from: THREE.Vector3;
    middle: THREE.Vector3;
    ground: Ground;
    trees: Pick<Trees, 'placed' | 'topOf'>;
}

const EDGE = plate.radius + 17;

/** The part of the screen that the world takes, from 0 to 1, with some space around. */
function frameWorld(camera: THREE.Camera, { root, ground, trees }: Subject) {
    const { isPlate, surface } = ground;
    const box = new THREE.Box2();
    const point = new THREE.Vector3();
    const flat = new THREE.Vector2();
    const include = (x: number, y: number, z: number) => {
        point.set(x, y, z).applyMatrix4(root.matrixWorld).project(camera);
        box.expandByPoint(flat.set((point.x + 1) / 2, (1 - point.y) / 2));
    };
    for (let i = 0; i < 64; i += 1) {
        const angle = (i / 32) * Math.PI;
        for (const y of [-14, 20]) include(Math.cos(angle) * EDGE, y, Math.sin(angle) * EDGE);
    }
    for (let cell = 0; cell < CELLS; cell += 7) {
        if (isPlate[cell]) include(columnOf(cell) - HALF, surface(cell), rowOf(cell) - HALF);
    }
    for (const prop of trees.placed) include(columnOf(prop.cell) - HALF, trees.topOf(prop), rowOf(prop.cell) - HALF);
    return box.expandByScalar(picture.padding / 2);
}

function writeFooter(context: CanvasRenderingContext2D, { name, shape }: Caption, top: number) {
    const { width, footer } = picture;
    const { fontFamily } = getComputedStyle(document.body);
    const size = plate.radius * 2;
    context.fillStyle = '#121218';
    context.fillRect(0, top, width, footer);
    context.fillStyle = '#ffffff';
    context.font = `36px ${fontFamily}`;
    context.fillText(name, 28, top + 44, width - 260);
    context.fillStyle = '#a9a9b4';
    context.font = `18px ${fontFamily}`;
    context.fillText(`${shape}, ${size} x ${size} blocks. A sketch, not a finished map.`, 28, top + 76);
    context.textAlign = 'right';
    context.fillStyle = '#c79bff';
    context.fillText('exo-terrain.xyz', width - 28, top + 44);
}

/**
 * Takes a picture of the world alone, cut close to it, with its name below. It draws on the canvas of the page,
 * and the next frame covers it before the browser shows anything.
 * @param layer - layer of the things that can be seen
 */
export function takePicture(subject: Subject, caption: Caption, layer: number) {
    const { renderer, root, from, middle } = subject;
    const source = renderer.domElement;
    const camera = new THREE.PerspectiveCamera(kitchenView.fov, source.width / source.height, kitchenView.near, 100);
    camera.layers.set(layer);
    camera.position.copy(from).sub(middle).setLength(kitchenView.distance).add(middle).applyMatrix4(root.matrixWorld);
    camera.lookAt(middle.clone().applyMatrix4(root.matrixWorld));
    camera.updateMatrixWorld();

    const { min, max } = frameWorld(camera, subject);
    const width = (max.x - min.x) * source.width;
    const height = (max.y - min.y) * source.height;
    const zoom = Math.min(source.width / width, source.height / height);
    camera.setViewOffset(source.width, source.height, min.x * source.width, min.y * source.height, source.width / zoom, source.height / zoom);

    const clearColor = renderer.getClearColor(new THREE.Color());
    renderer.setClearColor(picture.background);
    renderer.render(root, camera);
    renderer.setClearColor(clearColor);

    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d')!;
    const top = Math.round((picture.width * height) / width);
    canvas.width = picture.width;
    canvas.height = top + picture.footer;
    context.imageSmoothingQuality = 'high';
    context.drawImage(source, 0, 0, width * zoom, height * zoom, 0, 0, picture.width, top);
    writeFooter(context, caption, top);
    return new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The picture was not made'))), 'image/png');
    });
}
