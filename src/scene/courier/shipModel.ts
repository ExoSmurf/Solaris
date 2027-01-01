import * as THREE from 'three';
import { courier } from '../../config/courier.ts';
import type { Spacecraft } from '../world/spacecraft.ts';
import type { Flight } from './ship.ts';

const SHIP_LAYER = 500;
const BEAM_LAYER = 150;

/** Paint of the ships. The parts that shine keep their own light from the `light` attribute of the model. */
function createPaint() {
    const paint = new THREE.MeshLambertMaterial({ vertexColors: true });
    paint.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nattribute vec3 light;\nvarying vec3 vLight;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLight = light;');
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vLight;')
            .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vLight;');
    };
    return paint;
}

/** Light of the beam: two bright edges, which are visible also on a bright render, and stripes that run up to the ship. */
const createBeamPaint = () => new THREE.ShaderMaterial({
    uniforms: { power: { value: 0 }, time: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
        uniform float power;
        uniform float time;
        varying vec2 vUv;
        void main() {
            float side = abs(vUv.x - 0.5) * 2.0;
            float edge = smoothstep(0.78, 0.92, side);
            float stripe = smoothstep(0.55, 0.75, fract(vUv.y * 4.0 - time * 3.0));
            gl_FragColor = vec4(mix(vec3(0.42, 0.25, 0.95), vec3(1.0), max(edge, stripe * 0.7)), power * (0.3 + 0.3 * stripe + 0.4 * edge));
        }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
});

/** Makes the models of ships with their beams. Ships of one kind share their geometry. */
export function createShipyard({ read }: Spacecraft) {
    const paint = createPaint();
    const hulls = new Map(courier.ships.map((name) => {
        const hull = read(name);
        hull.center();
        hull.computeBoundingSphere();
        const size = courier.ship.radius / hull.boundingSphere!.radius;
        hull.scale(size, size, size);
        return [name, hull];
    }));

    /** Builds one ship. */
    function build(name: string) {
        const object = new THREE.Group();
        const hull = new THREE.Mesh(hulls.get(name)!, paint);
        const light = createBeamPaint();
        const shape = new THREE.PlaneGeometry(1, 1);
        const beam = new THREE.Mesh(shape, light);
        beam.frustumCulled = false;
        object.add(hull, beam);

        return {
            object,

            /** Puts the ship where it flies, and its beam between it and the card. */
            pose({ x, y, yaw, bank, beam: power, rope, time }: Flight) {
                hull.position.set(x.value, y.value, SHIP_LAYER);
                hull.rotation.set(0.42 + y.speed * 0.0006, yaw.value, bank.value);
                beam.visible = power > 0.02 && rope !== null;
                if (!rope) return;
                const length = Math.hypot(rope.x.value - x.value, rope.y.value - y.value) || 1;
                const right = { x: (rope.y.value - y.value) / length, y: (x.value - rope.x.value) / length };
                const wide = rope.width * 0.4;
                const corners = [[x.value, y.value, -9], [x.value, y.value, 9], [rope.x.value, rope.y.value, -wide], [rope.x.value, rope.y.value, wide]];
                corners.forEach(([atX, atY, out], i) => shape.attributes.position.setXYZ(i, atX + right.x * out, atY + right.y * out, BEAM_LAYER));
                shape.attributes.position.needsUpdate = true;
                light.uniforms.power.value = power;
                light.uniforms.time.value = time;
            },

            /** Frees the GPU memory of the beam. */
            dispose() {
                shape.dispose();
                light.dispose();
            },
        };
    }

    return {
        build,

        /** Frees the GPU memory of all ships. */
        dispose() {
            paint.dispose();
            for (const hull of hulls.values()) hull.dispose();
        },
    };
}
