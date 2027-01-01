import * as THREE from 'three';
import { courier } from '../../config/courier.ts';
import { kitchenFiles } from '../../config/kitchen.ts';
import { isMotionReduced } from '../../lib/reducedMotion.ts';
import { uiScale } from '../../lib/uiScale.ts';
import { viewportSize } from '../../lib/viewport.ts';
import { loadModel } from '../world/solarSystem.ts';
import type { Spacecraft } from '../world/spacecraft.ts';
import type { Card } from './card.ts';
import { createPicture, findArea } from './picture.ts';
import type { Area } from './picture.ts';
import { createPlay } from './play.ts';
import type { Choice } from './play.ts';

export type Courier = ReturnType<typeof createCourier>;

interface Options {
    renderer: THREE.WebGLRenderer;
    /** Model of the character. The courier makes its own copy. */
    guide: THREE.Object3D;
    spacecraft: Spacecraft;
}

interface Stage {
    /** Canvas over the interface. The courier sets its place and size. */
    canvas: HTMLCanvasElement;
    /** The Commission button. The courier moves it a little when something hits it. */
    button: HTMLElement;
    /** Called when a render is hidden behind the button, so the number on it can grow. */
    onStored: (src: string) => void;
}

interface Liked {
    src: string;
    /** Width divided by height. */
    ratio: number;
}

/** Space around the button for the cards that wait under it, in units of the design. */
const RESTING: Area = { left: -120, right: 120, top: 30, bottom: -60 };
/** Space around the render and the button for everything that flies and falls. */
const FLYING = { left: 640, right: 130, bottom: 240 };

/** Loads the picture of a card outside the main thread. Without it the card is plain. */
async function loadTexture(src: string) {
    const texture = new THREE.Texture();
    texture.colorSpace = THREE.SRGBColorSpace;
    try {
        const file = await (await fetch(src)).blob();
        texture.image = await createImageBitmap(file, { imageOrientation: 'flipY' });
        texture.flipY = false;
        texture.needsUpdate = true;
    } catch (error) {
        console.warn(`The card has no picture: ${src}`, error);
    }
    return texture;
}

/**
 * Small ships that carry liked renders to the Commission button, where Exo hides them.
 * It uses the renderer of the page and draws on its own canvas over the interface, only while something moves.
 */
export function createCourier({ renderer, guide, spacecraft }: Options) {
    let stage: Stage | null = null;
    let origin = { x: 0, y: 0 };
    let scale = 1;
    let region = { left: 0, top: 0, width: 0, height: 0 };
    let drawn = { x: 0, y: 0, width: 0, height: 0 };
    let isChanged = false;
    let isDisposed = false;
    const play = createPlay({ onStored: (src) => stage?.onStored(src) });
    const picture = createPicture({ renderer, guide, spacecraft });

    /** Finds the button on the page. All places are counted from the middle of its lower edge. */
    function measure() {
        if (!stage) return;
        const { left, width, bottom } = stage.button.getBoundingClientRect();
        if (!width) return;
        scale = uiScale();
        origin = { x: left + width / 2, y: bottom + play.button.value * scale };
        picture.setButton(-width / 2 / scale);
        isChanged = true;
    }

    /** Gives the canvas the place and size of an area, not bigger than the page. */
    function cover(area: Area) {
        if (!stage) return;
        const page = viewportSize();
        const left = Math.max(0, Math.floor(origin.x + area.left * scale));
        const top = Math.max(0, Math.floor(origin.y - area.top * scale));
        const width = Math.min(page.width, Math.ceil(origin.x + area.right * scale)) - left;
        const height = Math.min(page.height, Math.ceil(origin.y - area.bottom * scale)) - top;
        region = { left, top, width, height };
        const { canvas } = stage;
        const ratio = window.devicePixelRatio;
        canvas.width = Math.ceil(width * ratio);
        canvas.height = Math.ceil(height * ratio);
        Object.assign(canvas.style, { left: `${left}px`, top: `${top}px`, width: `${canvas.width / ratio}px`, height: `${canvas.height / ratio}px` });
        drawn = { x: 0, y: 0, width: 0, height: 0 };
        isChanged = true;
    }

    /** Area for a flight from this place of the page to the button. */
    function pathFrom(from: DOMRect): Area {
        return {
            left: Math.min((from.left - origin.x) / scale - 60, -FLYING.left),
            right: Math.max((from.right - origin.x) / scale + 20, FLYING.right),
            top: origin.y / scale,
            bottom: Math.min((origin.y - from.bottom) / scale - 40, -FLYING.bottom),
        };
    }

    async function addPicture(card: Card) {
        const texture = await loadTexture(card.src);
        if (isDisposed || !play.has(card)) {
            texture.dispose();
            return;
        }
        if (texture.image) renderer.initTexture(texture);
        picture.addCard(card, texture);
        card.isReady = true;
        isChanged = true;
    }

    /** The part of the canvas with everything that is visible, in pixels of the canvas. */
    function findPixels() {
        const area = findArea(play);
        if (!area) return null;
        const ratio = window.devicePixelRatio;
        const toX = (x: number) => (origin.x + x * scale - region.left) * ratio;
        const toY = (y: number) => (origin.y - y * scale - region.top) * ratio;
        const x = Math.max(0, Math.floor(toX(area.left)));
        const y = Math.max(0, Math.floor(toY(area.top)));
        const width = Math.min(stage!.canvas.width, Math.ceil(toX(area.right))) - x;
        const height = Math.min(stage!.canvas.height, Math.ceil(toY(area.bottom))) - y;
        return width > 0 && height > 0 ? { x, y, width, height } : null;
    }

    /** Draws the visible part. */
    function paint() {
        const context = stage?.canvas.getContext('2d');
        if (!context) return;
        context.clearRect(drawn.x, drawn.y, drawn.width, drawn.height);
        const pixels = findPixels();
        drawn = pixels ?? { x: 0, y: 0, width: 0, height: 0 };
        if (!pixels) return;
        const { x, y, width, height } = pixels;
        const unit = window.devicePixelRatio * scale;
        const left = (region.left - origin.x) / scale + x / unit;
        const top = (origin.y - region.top) / scale - y / unit;
        const page = renderer.domElement;
        const shrink = Math.min(courier.sharpness, Math.min(courier.buffer.width, page.width) / width, Math.min(courier.buffer.height, page.height) / height);
        const smallWidth = Math.floor(width * shrink);
        const smallHeight = Math.floor(height * shrink);
        picture.draw(play, { left, top, right: left + width / unit, bottom: top - height / unit }, smallWidth, smallHeight);
        context.imageSmoothingQuality = 'high';
        context.drawImage(page, 0, page.height - smallHeight, smallWidth, smallHeight, x, y, width, height);
    }

    function shakeButton() {
        if (stage) stage.button.style.translate = play.button.isStill(0.1) ? '' : `0 ${(-play.button.value * scale).toFixed(2)}px`;
    }

    function resize() {
        measure();
        cover(play.isActive ? { left: -origin.x / scale, right: FLYING.right, top: origin.y / scale, bottom: -viewportSize().height / scale } : RESTING);
    }

    return {
        /** Connects the courier to the page. Returns the function that disconnects it. */
        attach(next: Stage) {
            stage = next;
            measure();
            cover(RESTING);
            window.addEventListener('resize', resize);
            return () => {
                if (stage !== next) return;
                next.button.style.translate = '';
                stage = null;
                window.removeEventListener('resize', resize);
            };
        },

        /** Compiles the shaders before the first flight. */
        warm: picture.warm,

        /** Whether anything moves and has to be drawn. */
        get isActive() { return play.isActive; },

        /**
         * Sends a ship for a render. With reduced motion, or without a place to start from, the card is under the button at once.
         * @param from - place of the render on the page
         * @param choice - act and ship to use instead of random ones
         */
        send(render: Liked, from: DOMRect | null, choice?: Choice) {
            measure();
            if (!from || !from.width || isMotionReduced()) {
                addPicture(play.place(render));
                return;
            }
            const wasActive = play.isActive;
            const needed = pathFrom(from);
            if (!wasActive || (needed.left * scale + origin.x < region.left - 1) || (origin.y - needed.bottom * scale > region.top + region.height + 1)) cover(needed);
            const box = {
                x: (from.left + from.width / 2 - origin.x) / scale,
                y: (origin.y - from.top - from.height / 2) / scale,
                width: from.width / scale,
                height: from.height / scale,
            };
            addPicture(play.send(render, box, origin.y / scale, choice));
        },

        /** Takes a render back. Its card falls from the ship, from the hand or from under the button. */
        remove(src: string) {
            if (!play.isActive) cover({ ...RESTING, bottom: -FLYING.bottom });
            play.remove(src, isMotionReduced());
            isChanged = true;
        },

        /** Moves everything by this many seconds. */
        update(dt: number) {
            if (!play.isActive) return;
            play.update(dt * courier.speed);
            shakeButton();
            isChanged = true;
            picture.forget(play.has);
            if (!play.isActive) cover(RESTING);
        },

        /** Draws the animation, if anything changed. Call it just before the scene is drawn, because it uses the canvas of the page. */
        draw() {
            if (!isChanged || !stage) return;
            isChanged = false;
            paint();
        },

        /** Stops everything and frees the GPU memory. */
        dispose() {
            isDisposed = true;
            if (stage) stage.button.style.translate = '';
            stage = null;
            window.removeEventListener('resize', resize);
            picture.dispose();
        },
    };
}

/**
 * Downloads the character and prepares the courier. Call it after the page has started, because nobody needs it earlier.
 */
export async function loadCourier({ renderer, spacecraft }: Omit<Options, 'guide'>) {
    const courierReady = createCourier({ renderer, spacecraft, guide: await loadModel(kitchenFiles.guide) });
    await courierReady.warm();
    return courierReady;
}
