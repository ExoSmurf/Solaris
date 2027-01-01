import * as THREE from 'three';
import { courier } from '../../config/courier.ts';
import type { Spacecraft } from '../world/spacecraft.ts';
import type { Card } from './card.ts';
import { createCardModel } from './cardModel.ts';
import { createExoModel } from './exoModel.ts';
import type { Play } from './play.ts';
import type { Flight } from './ship.ts';
import { createShipyard } from './shipModel.ts';

/** Part of the page in units of the design. */
export interface Area {
    left: number;
    right: number;
    top: number;
    bottom: number;
}

const MARK_LAYER = 450;
const RAYS = 6;
const { buffer, exo: exoConfig, ship: fleet } = courier;

/** Copies a picture to the canvas of the page with the colors of the interface, so a card looks the same as its render. */
function createCopier(map: THREE.Texture) {
    const copier = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
        uniforms: { map: { value: map }, part: { value: new THREE.Vector2(1, 1) } },
        vertexShader: 'uniform vec2 part; varying vec2 vUv; void main() { vUv = uv * part; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: `
            uniform sampler2D map;
            varying vec2 vUv;
            void main() {
                vec4 pixel = texture2D(map, vUv);
                gl_FragColor = vec4(pixel.rgb / max(pixel.a, 0.001), 1.0);
                #include <colorspace_fragment>
                gl_FragColor = vec4(gl_FragColor.rgb * pixel.a, pixel.a);
            }`,
        blending: THREE.NoBlending,
        depthTest: false,
        depthWrite: false,
    }));
    copier.frustumCulled = false;
    return { copier, scene: new THREE.Scene().add(copier) };
}

/** Rays around a place where something was caught. */
function createRays() {
    const material = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    const rays = new THREE.Group();
    for (let i = 0; i < RAYS; i += 1) rays.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material));
    return {
        object: rays,
        pose({ x, y, part }: { x: number; y: number; part: number }) {
            rays.position.set(x, y, MARK_LAYER);
            rays.children.forEach((ray, i) => {
                const angle = (i / RAYS) * Math.PI * 2 + 0.4;
                const out = 16 + 26 * (1 - (1 - part) ** 3);
                ray.position.set(Math.cos(angle) * out, Math.sin(angle) * out, 0);
                ray.rotation.z = angle;
                ray.scale.set(15 * (1 - part) + 0.01, 4 * (1 - part) + 0.01, 1);
            });
        },
        dispose() {
            material.dispose();
            for (const ray of rays.children) (ray as THREE.Mesh).geometry.dispose();
        },
    };
}

/** The smallest area with everything that is visible now. Null when nothing is. */
export function findArea({ exo, cards, flights, marks }: Pick<Play, 'exo' | 'cards' | 'flights' | 'marks'>): Area | null {
    const area = { left: Infinity, right: -Infinity, top: -Infinity, bottom: Infinity };
    const add = (x: number, y: number, far: number) => {
        area.left = Math.min(area.left, x - far);
        area.right = Math.max(area.right, x + far);
        area.top = Math.max(area.top, y + far);
        area.bottom = Math.min(area.bottom, y - far);
    };
    for (const { x, y, width, height } of cards) add(x.value, y.value, Math.hypot(width, height) / 2 + 3);
    for (const { x, y } of flights) add(x.value, y.value, fleet.radius + 4);
    for (const { x, y } of marks) add(x, y, 60);
    if (!exo.isHidden) {
        const head = exo.head;
        add(exo.arm.hand.x, exo.arm.hand.y, 34);
        add(exo.shoulder.x, exo.shoulder.y, 24);
        add(head.x, head.y, 54);
        add(exoConfig.holdingPlace.x, exoConfig.holdingPlace.y, 34);
    }
    return Number.isFinite(area.left) ? area : null;
}

/** Draws the animation with the renderer of the page, aside from the scene. */
export function createPicture({ renderer, guide, spacecraft }: { renderer: THREE.WebGLRenderer; guide: THREE.Object3D; spacecraft: Spacecraft }) {
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 2400);
    const edge = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
    const side = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0);
    const sun = new THREE.DirectionalLight('#ffffff', 2.4);
    const backLight = new THREE.DirectionalLight('#b79dff', 3);
    const target = new THREE.WebGLRenderTarget(buffer.width, buffer.height, { type: THREE.HalfFloatType, samples: 4 });
    const { copier, scene: copyScene } = createCopier(target.texture);
    const exoModel = createExoModel(guide, [edge, side]);
    const shipyard = createShipyard(spacecraft);
    const rays = [createRays(), createRays()];
    const cardModels = new Map<Card, ReturnType<typeof createCardModel>>();
    const shipModels = new Map<Flight, ReturnType<typeof shipyard.build>>();

    camera.position.z = 1400;
    sun.position.set(-30, 40, 60);
    backLight.position.set(-60, -40, 15);
    target.scissorTest = true;
    scene.add(new THREE.HemisphereLight('#ffffff', '#b09aff', 4), sun, backLight, exoModel.object, ...rays.map(({ object }) => object));

    /** Removes the models of things that are gone, and adds the models of new ships. */
    function match({ cards, flights }: Play) {
        for (const [flight, model] of shipModels) {
            if (flights.includes(flight)) continue;
            scene.remove(model.object);
            model.dispose();
            shipModels.delete(flight);
        }
        for (const flight of flights) {
            if (shipModels.has(flight)) continue;
            const model = shipyard.build(flight.model);
            shipModels.set(flight, model);
            scene.add(model.object);
        }
        for (const [card, model] of cardModels) model.object.visible = cards.includes(card);
    }

    function pose(play: Play) {
        edge.constant = play.button.value;
        exoModel.pose(play.exo);
        for (const [flight, model] of shipModels) model.pose(flight);
        for (const [card, model] of cardModels) model.pose(card);
        rays.forEach(({ object, pose: place }, i) => {
            const mark = play.marks[i];
            object.visible = mark !== undefined;
            if (mark) place(mark);
        });
    }

    /** Runs something with the settings of the renderer that this picture needs, and puts the old ones back. */
    function borrow(work: () => void) {
        const alpha = renderer.getClearAlpha();
        const { autoClear, localClippingEnabled } = renderer;
        renderer.setClearAlpha(0);
        renderer.localClippingEnabled = true;
        renderer.setRenderTarget(target);
        work();
        renderer.setRenderTarget(null);
        renderer.setClearAlpha(alpha);
        renderer.localClippingEnabled = localClippingEnabled;
        renderer.autoClear = autoClear;
    }

    return {
        /** Adds a card. `left` is the left edge of the button, behind which cards and Exo can hide. */
        addCard(card: Card, texture: THREE.Texture) {
            const model = createCardModel(texture, edge, side);
            cardModels.set(card, model);
            scene.add(model.object);
        },

        /** Sets the left edge of the button. What is higher than the button and not to the left of it is covered. */
        setButton(left: number) {
            side.constant = left;
        },

        /** Frees the models of cards that will not come back. */
        forget(isNeeded: (card: Card) => boolean) {
            for (const [card, model] of cardModels) {
                if (isNeeded(card)) continue;
                scene.remove(model.object);
                model.dispose();
                cardModels.delete(card);
            }
        },

        /** Compiles the shaders and sends the models to the graphics card, so the first click does not stop the page. */
        async warm() {
            const ships = courier.ships.map((name) => shipyard.build(name));
            const sample = createCardModel(new THREE.DataTexture(new Uint8Array(4), 1, 1), edge, side);
            const samples = [...ships, sample];
            for (const { object } of samples) scene.add(object);
            Object.assign(camera, { left: -300, right: 300, top: 200, bottom: -200 });
            camera.updateProjectionMatrix();
            const compiling: Promise<unknown>[] = [];
            borrow(() => {
                compiling.push(renderer.compileAsync(scene, camera));
                renderer.setRenderTarget(null);
                compiling.push(renderer.compileAsync(copyScene, camera));
            });
            await Promise.all(compiling);
            borrow(() => renderer.render(scene, camera));
            for (const model of samples) {
                scene.remove(model.object);
                model.dispose();
            }
        },

        /**
         * Draws an area to the left bottom corner of the canvas of the page. The next frame of the scene covers it before the browser shows anything.
         * The picture is drawn aside first, like the guide in the kitchen: some graphics cards lose it when only a part of the page is cleared.
         * @param width - size of the picture in pixels of the screen
         */
        draw(play: Play, area: Area, width: number, height: number) {
            match(play);
            pose(play);
            Object.assign(camera, area);
            camera.updateProjectionMatrix();
            target.viewport.set(0, 0, width, height);
            target.scissor.set(0, 0, width, height);
            copier.material.uniforms.part.value.set(width / buffer.width, height / buffer.height);
            borrow(() => {
                renderer.render(scene, camera);
                renderer.setRenderTarget(null);
                renderer.autoClear = false;
                const ratio = renderer.getPixelRatio();
                const full = renderer.getViewport(new THREE.Vector4());
                renderer.setViewport(0, 0, width / ratio, height / ratio);
                renderer.render(copyScene, camera);
                renderer.setViewport(full);
            });
        },

        /** Frees the GPU memory. */
        dispose() {
            target.dispose();
            copier.geometry.dispose();
            copier.material.dispose();
            exoModel.dispose();
            shipyard.dispose();
            for (const model of [...cardModels.values(), ...shipModels.values(), ...rays]) model.dispose();
        },
    };
}
