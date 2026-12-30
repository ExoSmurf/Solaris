import * as THREE from 'three';
import type { cityLight } from '../../config/city.ts';
import { KIND } from './blockGrid.ts';

type Uniform = THREE.IUniform<number>;

const FACE = `
float random(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }

/** One face of a block: 4 by 4 pixels that melt into one color when they get too small to see. */
vec3 face(vec3 shade, vec3 light, vec2 at, vec2 info, float time) {
    vec2 pixel = floor(clamp(at, 0.0, 0.9999) * 4.0);
    float near = 1.0 - smoothstep(0.3, 0.9, max(fwidth(at.x), fwidth(at.y)) * 4.0);
    float grain = random(vec3(pixel, floor(info.y * 97.0)));
    vec3 color = shade * (1.0 + (grain - 0.5) * 0.2 * near);
    bool isMiddle = pixel.y == 1.0 || pixel.y == 2.0;
    int kind = int(info.x + 0.5);
    if (kind == ${KIND.windows}) {
        float lit = isMiddle ? step(0.42, random(vec3(pixel.x, floor(info.y * 531.0), 3.0))) : 0.0;
        return mix(shade * 0.75 + light * 0.3, mix(shade * 0.55, light, lit), near);
    }
    if (kind == ${KIND.glow}) return light * (0.92 + 0.16 * grain * near);
    if (kind == ${KIND.vent}) return color * mix(0.72, mod(pixel.y, 2.0) == 0.0 ? 0.42 : 1.0, near);
    if (kind == ${KIND.blink}) return color + light * step(0.62, fract(time * 0.6 + info.y));
    if (kind == ${KIND.stripe}) return mix(color, light, mix(0.5, isMiddle ? 1.0 : 0.0, near));
    return color;
}`;

const OUTPUT = `
    #include <tonemapping_fragment>
    #include <colorspace_fragment>`;

/**
 * Material of the city and the carrier. Their light is already in the colors, so they need no lamps.
 */
export function createHullMaterial(time: Uniform, shine: number) {
    return new THREE.ShaderMaterial({
        uniforms: { time, shine: { value: shine } },
        vertexShader: `
            attribute vec3 shade; attribute vec3 light; attribute vec2 info;
            varying vec3 vShade; varying vec3 vLight; varying vec2 vAt; flat varying vec2 vInfo;
            void main() {
                vShade = shade; vLight = light; vAt = uv; vInfo = info;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }`,
        fragmentShader: `
            uniform float time; uniform float shine;
            varying vec3 vShade; varying vec3 vLight; varying vec2 vAt; flat varying vec2 vInfo;
            ${FACE}
            void main() {
                gl_FragColor = vec4(face(vShade, vLight, vAt, vInfo, time) * shine, 1.0);
                ${OUTPUT}
            }`,
    });
}

const SKETCH_VERTEX = 'varying float vHeight; void main() { vHeight = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

/**
 * Lines of the sketch. The ones below `level` are gone, because the gray blocks are already there.
 */
export function createLineMaterial(time: Uniform, level: Uniform) {
    return new THREE.ShaderMaterial({
        uniforms: { time, level },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: SKETCH_VERTEX,
        fragmentShader: `
            uniform float time; uniform float level; varying float vHeight;
            void main() {
                if (vHeight < level) discard;
                float sweep = pow(1.0 - abs(fract(time * 0.18) * 34.0 - 15.0 - vHeight) / 34.0, 22.0);
                gl_FragColor = vec4(vec3(0.5, 0.3, 1.0) * (1.15 + 1.6 * sweep), 1.0);
                ${OUTPUT}
            }`,
    });
}

/**
 * The dark sheet under the lines of the sketch. It hides the lines at the back.
 */
export function createSheetMaterial(level: Uniform) {
    return new THREE.ShaderMaterial({
        uniforms: { level },
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
        vertexShader: SKETCH_VERTEX,
        fragmentShader: `
            uniform float level; varying float vHeight;
            void main() {
                if (vHeight < level) discard;
                gl_FragColor = vec4(0.012, 0.007, 0.034, 1.0);
                ${OUTPUT}
            }`,
    });
}

/** How far ahead of the lowest block the highest one starts, so the last block lands exactly at the end of the step. */
export const BUILD_SPREAD = 1.06;

/**
 * Material of the client's world. While `part` goes from 0 to 1, the blocks land in one gray color.
 * From 1 to 2 the real colors spread from the bottom, and the late blocks (trees, water, lamps) land.
 */
export function createWorldMaterial(time: Uniform, part: Uniform) {
    const spread = BUILD_SPREAD.toFixed(3);
    return new THREE.ShaderMaterial({
        uniforms: { time, part },
        vertexShader: `
            uniform float part;
            attribute vec3 shade; attribute vec3 light; attribute vec3 clay; attribute vec2 info; attribute vec4 cell;
            varying vec3 vShade; varying vec3 vLight; varying vec3 vClay; varying vec2 vAt; varying float vGrow; varying float vPaint; flat varying vec2 vInfo;
            void main() {
                vShade = shade; vLight = light; vClay = clay; vAt = uv; vInfo = info;
                vGrow = clamp((part * ${spread} - cell.w) * 18.0, 0.0, 1.0);
                vPaint = cell.w > 1.0 ? 1.0 : clamp(((part - 1.0) * ${spread} - cell.w) * 12.0, 0.0, 1.0);
                vec3 place = cell.xyz + (position - cell.xyz) * smoothstep(0.0, 0.7, vGrow) + vec3(0.0, 5.0 * pow(1.0 - vGrow, 2.0), 0.0);
                gl_Position = projectionMatrix * modelViewMatrix * vec4(place, 1.0);
            }`,
        fragmentShader: `
            uniform float time;
            varying vec3 vShade; varying vec3 vLight; varying vec3 vClay; varying vec2 vAt; varying float vGrow; varying float vPaint; flat varying vec2 vInfo;
            ${FACE}
            void main() {
                vec3 color = mix(vClay, face(vShade, vLight, vAt, vInfo, time), vPaint);
                color += vec3(0.5, 0.28, 1.0) * (0.7 * (1.0 - smoothstep(0.7, 1.0, vGrow)) + 1.2 * vPaint * (1.0 - vPaint));
                gl_FragColor = vec4(color, 1.0);
                ${OUTPUT}
            }`,
    });
}

/**
 * Material of the small moving things: ships and drones. The same sun lights them, without shadows.
 */
export function createPropMaterial({ sun, sunColor, above, below }: typeof cityLight) {
    return new THREE.ShaderMaterial({
        uniforms: {
            sun: { value: new THREE.Vector3(...sun).normalize() },
            key: { value: new THREE.Color(sunColor.color).multiplyScalar(sunColor.power) },
            above: { value: new THREE.Color(above) },
            below: { value: new THREE.Color(below) },
        },
        vertexColors: true,
        vertexShader: `
            uniform vec3 sun; uniform vec3 key; uniform vec3 above; uniform vec3 below;
            attribute vec3 light;
            varying vec3 vShine;
            void main() {
                vec3 n = normalize(mat3(instanceMatrix) * normal);
                vShine = color * (mix(below, above, 0.5 + 0.5 * n.y) * 1.5 + key * max(0.0, dot(n, sun))) + light;
                gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
            }`,
        fragmentShader: `varying vec3 vShine; void main() { gl_FragColor = vec4(vShine, 1.0); ${OUTPUT} }`,
    });
}

/**
 * The shield in the mouth of the harbor: light made of big pixels, stronger at its edges.
 */
export function createShieldMaterial(time: Uniform, [width, height]: [number, number], color: number) {
    return new THREE.ShaderMaterial({
        uniforms: { time, size: { value: new THREE.Vector2(width, height) }, tint: { value: new THREE.Color(color) } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: 'varying vec2 vAt; void main() { vAt = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `
            uniform float time; uniform vec2 size; uniform vec3 tint;
            varying vec2 vAt;
            void main() {
                vec2 pixel = floor(vAt * size);
                float wave = 0.5 + 0.5 * sin(pixel.y * 0.55 - time * 1.6 + 2.0 * sin(pixel.x * 0.23 + time * 0.5));
                vec2 border = min(pixel, size - 1.0 - pixel);
                float rim = pow(max(0.0, 1.0 - min(border.x, border.y) / 7.0), 2.0);
                gl_FragColor = vec4(tint * (0.05 + 0.05 * step(0.6, wave) + 0.8 * rim), 1.0);
                ${OUTPUT}
            }`,
    });
}
