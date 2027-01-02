import * as THREE from 'three';
import { viewportSize } from '../../lib/viewport.ts';

type Angles = [number, number, number];
type Joint = 'rightArm' | 'rightElbow' | 'leftArm' | 'leftElbow' | 'rightLeg' | 'rightKnee' | 'leftLeg' | 'leftKnee';
type Phase = 'sit' | 'reach' | 'hang' | 'land' | 'fall';

/** Where the guide looks for some time: at the visitor, or at a place on the screen. */
export interface Glance {
    seconds: number;
    at: 'visitor' | { x: number; y: number };
    isPointing?: boolean;
}

interface Surroundings {
    /** Angle of the camera around the plate. When it turns fast, the guide has to hold on. */
    angle: number;
    isCooking: boolean;
    isServed: boolean;
    pointer: { x: number; y: number } | null;
}

/** Size of the picture of the guide, in pixels, and of one pixel of the skin in it. */
export const guideSize = { width: 200, height: 250 };
const UNIT = 6;
/** The edge that the hand holds, and the arm from the middle of the body to the hand. */
const HAND = [29.2, 15.5];
const ARM = [6, 17];
/** Lean at which the body lies on the counter. */
const LYING = -1.12;
const LONGEST_STEP = 0.006;
const JOINTS: Joint[] = ['rightArm', 'rightElbow', 'leftArm', 'leftElbow', 'rightLeg', 'rightKnee', 'leftLeg', 'leftKnee'];
const REMARKS = ['Hey!', 'I am sitting here.', 'The suit is new, careful.', 'One more and I fall over.'];

const POSES: Record<Phase, Record<Joint, Angles>> = {
    sit: { rightArm: [0.42, 0, -0.34], rightElbow: [-0.08, 0, 0], leftArm: [-0.85, 0, 0.14], leftElbow: [-0.75, 0, 0], rightLeg: [-1.55, -0.75, 0], rightKnee: [0, 0, 1.95], leftLeg: [-2.3, 0.22, 0], leftKnee: [2.25, 0, 0] },
    reach: { rightArm: [-2.3, 0, -0.5], rightElbow: [-0.2, 0, 0], leftArm: [0.5, 0, 0.5], leftElbow: [-0.4, 0, 0], rightLeg: [-1.2, -0.4, 0], rightKnee: [0.6, 0, 0.8], leftLeg: [-1.7, 0.15, 0], leftKnee: [1.9, 0, 0] },
    hang: { rightArm: [-3.14, 0, 0], rightElbow: [0, 0, 0], leftArm: [-0.5, 0, 0.9], leftElbow: [-0.45, 0, 0], rightLeg: [0.25, 0, -0.06], rightKnee: [0.4, 0, 0], leftLeg: [-0.2, 0, 0.06], leftKnee: [0.55, 0, 0] },
    land: { rightArm: [-0.55, 0, -0.75], rightElbow: [-0.5, 0, 0], leftArm: [-0.7, 0, 0.7], leftElbow: [-0.5, 0, 0], rightLeg: [-1.45, -0.25, 0], rightKnee: [2, 0, 0], leftLeg: [-1.65, 0.25, 0], leftKnee: [2.1, 0, 0] },
    fall: { rightArm: [-0.9, 0, -1.5], rightElbow: [-0.3, 0, 0], leftArm: [-1.1, 0, 1.3], leftElbow: [-0.4, 0, 0], rightLeg: [-1.3, -0.3, 0], rightKnee: [0.7, 0, 0], leftLeg: [-0.9, 0.3, 0], leftKnee: [1.1, 0, 0] },
};
const POINTING: Partial<Record<Joint, Angles>> = { rightArm: [-1.5, -0.75, 0], rightElbow: [-0.12, 0, 0] };

const { clamp } = THREE.MathUtils;

/** Numbers that chase their goals like on springs, so they arrive late, go too far and settle. */
function createSprings() {
    const springs = new Map<string, { value: number; speed: number }[]>();
    return {
        chase(name: string, goal: number[], stiffness: number, damping: number, dt: number) {
            const spring = springs.get(name) ?? goal.map((value) => ({ value, speed: 0 }));
            springs.set(name, spring);
            spring.forEach((part, i) => {
                part.speed += ((goal[i] - part.value) * stiffness - part.speed * damping) * dt;
                part.value += part.speed * dt;
            });
            return spring;
        },
        kick(name: string, axis: number, speed: number) {
            const spring = springs.get(name);
            if (spring) spring[axis].speed += speed;
        },
        valuesOf: (name: string) => (springs.get(name) ?? []).map(({ value }) => value) as Angles,
    };
}

/** A soft round shadow under the guide. */
function createShadow() {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const context = canvas.getContext('2d')!;
    const fade = context.createRadialGradient(32, 32, 2, 32, 32, 32);
    fade.addColorStop(0, 'rgba(0, 0, 0, 0.75)');
    fade.addColorStop(1, 'rgba(0, 0, 0, 0)');
    context.fillStyle = fade;
    context.fillRect(0, 0, 64, 64);
    const map = new THREE.CanvasTexture(canvas);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(26, 9), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
    shadow.position.set(12.5, 3.2, -40);
    return shadow;
}

/** Copies a picture to the screen as it is, with the colors of the page, and replaces everything that was there. */
function createCopier(map: THREE.Texture) {
    const copier = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
        uniforms: { map: { value: map } },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: `
            uniform sampler2D map;
            varying vec2 vUv;
            void main() {
                vec4 pixel = texture2D(map, vUv);
                gl_FragColor = vec4(pixel.rgb / max(pixel.a, 0.001), 1.0);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
                gl_FragColor = vec4(gl_FragColor.rgb * pixel.a, pixel.a);
            }`,
        blending: THREE.NoBlending,
        depthTest: false,
        depthWrite: false,
    }));
    copier.frustumCulled = false;
    return copier;
}

/**
 * The guide of the kitchen: the author's Minecraft character that sits on the counter, looks at what the visitor does,
 * and holds on to the edge when the camera turns too fast.
 * @param body - model with the joints as named nodes
 */
export function createGuide(body: THREE.Object3D) {
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(0, guideSize.width / UNIT, guideSize.height / UNIT, 0, 1, 300);
    const light = new THREE.DirectionalLight('#ffffff', 2.2);
    const shadow = createShadow();
    const target = new THREE.WebGLRenderTarget(guideSize.width * 2, guideSize.height * 2, { type: THREE.HalfFloatType, samples: 4 });
    const copier = createCopier(target.texture);
    const limb = (name: string) => body.getObjectByName(name)!;
    const { chase, kick, valuesOf } = createSprings();
    let phase: Phase = 'sit';
    let phaseTime = 0;
    let seconds = 0;
    let lastAngle: number | null = null;
    let turning = 0;
    let calmTime = 0;
    let lean = 0;
    let leanSpeed = 0;
    let grip = 0;
    let hasSwung = false;
    let gaze = [0, 0];
    let nextGaze = 2;
    let fallSide = 1;
    let pokes = 0;
    let lastPoke = -9;
    let glances: Glance[] = [];
    let pointer: Surroundings['pointer'] = null;

    camera.position.z = 120;
    light.position.set(-30, 40, 60);
    body.rotation.order = 'ZXY';
    for (const name of ['rightArm', 'leftArm', 'rightLeg', 'leftLeg']) limb(name).rotation.order = 'YXZ';
    scene.add(new THREE.HemisphereLight('#ffffff', '#b09aff', 7), light, body, shadow);

    function enter(next: Phase) {
        phase = next;
        phaseTime = 0;
    }

    function changePhase({ isServed }: Surroundings) {
        if (phase === 'sit' && Math.abs(turning) > 4.2 && !isServed) {
            enter('reach');
        } else if (phase === 'reach' && phaseTime > 0.16) {
            enter('hang');
            leanSpeed = -5;
            hasSwung = false;
        } else if (phase === 'hang' && calmTime > 0.3 && hasSwung && lean > LYING - 0.06 && Math.abs(leanSpeed) < 1.2) {
            enter('land');
            kick('root', 1, -10);
            kick('head', 0, 4);
        } else if (phase === 'land' && phaseTime > 0.42) {
            enter('sit');
            kick('root', 1, -24);
            kick('head', 0, 5);
            kick('leftArm', 0, 3);
        } else if (phase === 'fall' && phaseTime > 1.15) {
            enter('land');
        }
    }

    function moveLean(dt: number, wind: number) {
        if (phase === 'hang') {
            const goal = LYING + 0.05 - 0.86 * wind + wind * (Math.sin(seconds * 7.3) * 0.1 + Math.sin(seconds * 11.9 + 1) * 0.07);
            leanSpeed += ((goal - lean) * 42 - leanSpeed * 5.2) * dt;
            if (lean < LYING - 0.1) hasSwung = true;
            lean += leanSpeed * dt;
            if (lean < -2.2) {
                lean = -2.2;
                leanSpeed *= -0.25;
            }
            if (!hasSwung || lean <= LYING) return;
            lean = LYING;
            if (leanSpeed <= 0) return;
            if (leanSpeed > 1.5) {
                kick('rightLeg', 0, -leanSpeed * 2);
                kick('leftLeg', 0, -leanSpeed * 1.4);
            }
            leanSpeed *= -0.32;
            return;
        }
        const goals = { sit: clamp(-turning * 0.085, -0.3, 0.3), reach: -0.18, land: -0.12, fall: fallSide * 1.35 };
        const [stiffness, damping] = phase === 'fall' ? [48, 7] : [62, 8.6];
        leanSpeed += ((goals[phase] - lean) * stiffness - leanSpeed * damping) * dt;
        lean += leanSpeed * dt;
    }

    function moveBody(dt: number, wind: number, glance: Glance | null) {
        const isHanging = phase === 'hang';
        grip += (Number(isHanging) - grip) * Math.min(1, dt * (isHanging ? 7 : 14));
        const cos = Math.cos(lean);
        const sin = Math.sin(lean);
        const places: Record<Phase, Angles> = {
            sit: [12.5, 7.6 + Math.sin(seconds * 1.6) * 0.1, 0],
            reach: [14.5, 9.5, 4],
            hang: [HAND[0] - (cos * ARM[0] - sin * ARM[1]), HAND[1] - (sin * ARM[0] + cos * ARM[1]), 14],
            land: [13.5, 12.2, 3],
            fall: [12.5 - fallSide * 3.4, 9.2, 2],
        };
        const free = phase === 'land' ? 115 : 150;
        const stiffness = isHanging ? 140 + grip * 760 : free;
        const [, up] = chase('root', places[phase], stiffness, 2 * Math.sqrt(stiffness) * (isHanging ? 0.95 : 0.62), dt);
        if (!isHanging && up.value < 7) {
            up.value = 7;
            up.speed = Math.abs(up.speed) * 0.25;
        }
        const towards = Math.PI - 0.5 - (glance?.at === 'visitor' ? 0.75 : 0) - (glance?.isPointing ? 0.35 : 0) + clamp(turning * -0.08, -0.3, 0.3);
        const yaws: Record<Phase, number> = { sit: towards, reach: towards, hang: Math.PI, land: Math.PI - 0.25, fall: towards };
        const isSitting = phase === 'sit';
        chase('yaw', [yaws[phase]], isSitting ? 46 : 90, isSitting ? 10.5 : 15, dt);
        chase('fold', [isSitting || phase === 'fall' ? 1 : 0], 110, 16, dt);
        chase('pitch', [{ sit: 0.22, reach: 0.3, hang: 0, land: 0.38, fall: 0 }[phase]], 80, 13, dt);
        chase('head', headGoal(wind, glance), isHanging ? 70 : 85, isHanging ? 9 : 12.5, dt);
    }

    function headGoal(wind: number, glance: Glance | null): Angles {
        if (phase === 'hang') return [-0.35 + wind * 0.2 * Math.sin(seconds * 5), -0.45, 0.3];
        if (phase === 'fall') return [0.2, -0.9, -0.25 * fallSide];
        if (phase === 'land') return [0.3, -0.2, 0];
        const [yaw] = valuesOf('yaw');
        if (glance?.at === 'visitor') return [0.03, 0.62 - yaw, -lean * 0.6 + 0.08];
        const eye = { x: 85, y: viewportSize().height - 95 };
        if (glance) {
            const side = Math.PI - Math.atan2(glance.at.x - eye.x, 250) - yaw;
            return [-Math.atan2(eye.y - glance.at.y, 420), clamp(side, -1.25, 1.05), -lean * 0.6];
        }
        const at = pointer ?? { x: viewportSize().width / 2, y: viewportSize().height * 0.45 };
        const drift = pointer ? 0.3 : 1;
        const side = Math.PI - Math.atan2(at.x - eye.x, 620) - yaw + gaze[0] * drift;
        return [-Math.atan2(eye.y - at.y, 1000) * 0.8 + gaze[1] * drift, clamp(side, -1.25, 1.05), -lean * 0.6];
    }

    function moveLimbs(dt: number, wind: number, isCooking: boolean, glance: Glance | null) {
        const isSitting = phase === 'sit';
        const isHanging = phase === 'hang';
        const flap = (k: number) => (isHanging ? wind * Math.sin(seconds * (9.5 + k * 1.7) + k * 2.1) * (0.22 + k * 0.03) : 0);
        JOINTS.forEach((name, i) => {
            const goal: Angles = [...((glance?.isPointing && POINTING[name]) || POSES[phase][name])];
            const isLeg = /Leg|Knee/.test(name);
            const isHolding = isHanging && name.startsWith('right') && !isLeg;
            if (!isHolding) {
                goal[0] += flap(i + 1);
                goal[2] += flap(i + 4) * 0.35;
            }
            if (isSitting && name === 'leftArm') goal[0] += Math.sin(seconds * 1.6) * 0.025 + (isCooking ? Math.sin(seconds * 9) * 0.28 - 0.5 : 0);
            if (isSitting && name === 'rightArm' && !glance?.isPointing) goal[2] -= Math.max(0, -lean) * 0.7;
            if (isSitting && name === 'leftKnee' && isCooking) goal[0] += Math.max(0, Math.sin(seconds * 9)) * 0.12;
            if (isHolding) chase(name, goal, 420, 38, dt);
            else chase(name, goal, isLeg ? 95 : 125, isLeg ? 11 : 12.5, dt);
        });
    }

    function lookAround(dt: number) {
        if (glances.length) {
            glances[0].seconds -= dt;
            if (glances[0].seconds < 0) glances.shift();
        }
        nextGaze -= dt;
        if (nextGaze >= 0) return;
        nextGaze = 1.4 + Math.random() * 3.5;
        gaze = [(Math.random() - 0.5) * 0.34, (Math.random() - 0.5) * 0.14];
        if (phase === 'sit' && !glances.length && Math.random() < 0.1) glances = [{ at: 'visitor', seconds: 1.6 + Math.random() }];
    }

    function step(dt: number, around: Surroundings) {
        seconds += dt;
        phaseTime += dt;
        calmTime = Math.abs(turning) < 1.6 ? calmTime + dt : 0;
        const wind = clamp(Math.abs(turning) / 7, 0, 1);
        changePhase(around);
        lookAround(dt);
        const glance = phase === 'sit' ? glances[0] ?? null : null;
        moveLean(dt, wind);
        moveBody(dt, wind, glance);
        moveLimbs(dt, wind, around.isCooking, glance);
    }

    function pose() {
        const fold = clamp(valuesOf('fold')[0], 0, 1.1);
        body.position.set(...valuesOf('root'));
        body.rotation.set(valuesOf('pitch')[0], valuesOf('yaw')[0], lean);
        limb('head').rotation.set(...valuesOf('head'));
        for (const name of JOINTS) limb(name).rotation.set(...valuesOf(name));
        limb('rightLeg').position.set(-2, -4 + 2 * fold, fold);
        limb('leftLeg').position.set(2, -4 + 2 * fold, fold);
        const height = clamp((body.position.y - 7) / 16, 0, 1);
        shadow.position.x = clamp(body.position.x, 4, 26);
        shadow.material.opacity = 1 - height * 0.85;
        shadow.scale.setScalar(1 - height * 0.3);
    }

    return {
        scene,
        camera,

        /** Whether the guide is flying around and has no time to talk. */
        get isAway() { return phase === 'hang' || phase === 'reach'; },

        /** Moves the guide by one frame. */
        update(dt: number, around: Surroundings) {
            if (dt <= 0) return;
            const change = lastAngle === null ? 0 : around.angle - lastAngle;
            lastAngle = around.angle;
            pointer = around.pointer;
            turning += (Math.atan2(Math.sin(change), Math.cos(change)) / dt - turning) * Math.min(1, dt * 10);
            const steps = Math.max(1, Math.ceil(dt / LONGEST_STEP));
            for (let i = 0; i < steps; i += 1) step(dt / steps, around);
            pose();
        },

        /**
         * Draws the guide on its own canvas. The canvas of the page is used for a moment, and the next frame covers it
         * before the browser shows anything. The guide is drawn aside first: with only a part of the page cleared for it,
         * some graphics cards lost its body in one frame out of ten. When the canvas of the page is smaller than the
         * guide, the copied part is scaled down to fit.
         */
        draw(renderer: THREE.WebGLRenderer, canvas: HTMLCanvasElement) {
            const context = canvas.getContext('2d');
            if (!context) return;
            const { width, height } = canvas;
            const ratio = renderer.getPixelRatio();
            const alpha = renderer.getClearAlpha();
            renderer.setClearAlpha(0);
            renderer.setRenderTarget(target);
            renderer.render(scene, camera);
            renderer.setRenderTarget(null);
            renderer.setClearAlpha(alpha);

            renderer.autoClear = false;
            const page = renderer.domElement;
            const scale = Math.min(1, page.width / width, page.height / height);
            const copyWidth = Math.floor(width * scale);
            const copyHeight = Math.floor(height * scale);
            renderer.setViewport(0, 0, copyWidth / ratio, copyHeight / ratio);
            renderer.render(copier, camera);
            renderer.setViewport(0, 0, viewportSize().width, viewportSize().height);
            renderer.autoClear = true;
            context.imageSmoothingQuality = 'high';
            context.clearRect(0, 0, width, height);
            context.drawImage(page, 0, page.height - copyHeight, copyWidth, copyHeight, 0, 0, width, height);
        },

        /** Makes the guide look at these places, one after another. */
        look(list: Glance[]) {
            glances = list;
        },

        /**
         * Pushes the guide from one side: -1 is the left, 1 the right. Returns what the guide says to it, and whether it fell over.
         */
        poke(side: 1 | -1) {
            pokes = seconds - lastPoke < 2.6 ? pokes + 1 : 1;
            lastPoke = seconds;
            leanSpeed += side * 5.5;
            const pushes: [string, number, number][] = [['root', 0, -side * 26], ['root', 1, 14], ['head', 2, side * 7], ['head', 0, -5], ['leftArm', 2, 5], ['rightArm', 2, -5], ['leftLeg', 0, 2.5]];
            for (const push of pushes) kick(...push);
            if (phase !== 'sit') return null;
            if (pokes <= REMARKS.length) {
                glances = [{ at: 'visitor', seconds: 1.5 }];
                return { text: REMARKS[pokes - 1], isDown: false };
            }
            pokes = 0;
            fallSide = side;
            leanSpeed += side * 9;
            glances = [];
            enter('fall');
            return { text: 'Fine! From the beginning, then.', isDown: true };
        },

        /** Frees the GPU memory. */
        dispose() {
            target.dispose();
            copier.material.dispose();
            copier.geometry.dispose();
            scene.traverse((node) => {
                if (!(node instanceof THREE.Mesh)) return;
                node.geometry.dispose();
                node.material.map?.dispose();
                node.material.dispose();
            });
        },
    };
}
