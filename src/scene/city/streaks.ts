import * as THREE from 'three';
import { cityFlight } from '../../config/city.ts';

/**
 * Streaks of light that fly past the camera during the jump to the city. The shader moves them.
 */
export function createStreaks() {
    const { count, length, depth, radius, hue, hueRange } = cityFlight.streaks;
    const box = new THREE.BoxGeometry(1, 1, 1);
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = box.index;
    geometry.setAttribute('position', box.attributes.position);
    geometry.instanceCount = count;
    const places = new Float32Array(count * 4);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
        const angle = Math.random() * Math.PI * 2;
        const far = 0.9 + Math.random() ** 0.6 * (radius - 0.9);
        places.set([Math.cos(angle) * far, Math.sin(angle) * far, Math.random() * depth, 0.01 + Math.random() * 0.025], i * 4);
        new THREE.Color().setHSL(hue + Math.random() * hueRange, 0.75, 0.55 + Math.random() * 0.3).toArray(colors, i * 3);
    }
    geometry.setAttribute('place', new THREE.InstancedBufferAttribute(places, 4));
    geometry.setAttribute('tint', new THREE.InstancedBufferAttribute(colors, 3));
    const uniforms = { travel: { value: 0 }, power: { value: 0 } };
    const material = new THREE.ShaderMaterial({
        uniforms,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `
            uniform float travel; uniform float power;
            attribute vec4 place; attribute vec3 tint;
            varying vec3 vTint;
            void main() {
                float size = 0.05 + power * ${length.toFixed(1)};
                float z = -mod(place.z - travel, ${depth.toFixed(1)}) - 2.0;
                vTint = tint;
                vec3 spot = vec3(place.xy + position.xy * place.w, z + (position.z - 0.5) * size);
                gl_Position = projectionMatrix * modelViewMatrix * vec4(spot, 1.0);
            }`,
        fragmentShader: `
            uniform float power;
            varying vec3 vTint;
            void main() {
                gl_FragColor = vec4(vTint, min(1.0, power * 1.6));
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }`,
    });
    const object = new THREE.Mesh(geometry, material);
    object.frustumCulled = false;
    object.renderOrder = 10;
    object.visible = false;

    return {
        object,

        /** Puts the streaks in front of the camera. `power` from 0 to 1 is their length and light. */
        update(power: number, travel: number, camera: THREE.Camera) {
            object.visible = power > 0;
            uniforms.power.value = power;
            uniforms.travel.value = travel;
            object.position.copy(camera.position);
            object.quaternion.copy(camera.quaternion);
        },

        /** Frees the GPU memory. */
        dispose() {
            geometry.dispose();
            material.dispose();
        },
    };
}
