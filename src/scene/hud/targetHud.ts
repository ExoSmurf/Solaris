import * as THREE from 'three';
import { hud as hudConfig } from '../../config/settings.ts';
import { cameraStatus, createCameraStatus } from './cameraStatus.ts';
import {
    createLockBrackets,
    formatCoordinates,
    formatDelta,
    lockBracketsState,
    movementSpeed,
    searchCoordinates,
    searchSpread,
    smoothValue,
} from './lockBrackets.ts';
import type { BracketsState } from './lockBrackets.ts';
import { scaledHud } from '../../lib/uiScale.ts';
import { frameAround } from '../math.ts';
import type { CameraRig } from '../camera/cameraRig.ts';
import type { CelestialBody } from '../world/body.ts';

interface Deps {
    camera: THREE.PerspectiveCamera;
    cameraRig: CameraRig;
    scene: THREE.Scene;
    getBodies: () => CelestialBody[];
    isWarping: () => boolean;
}

const NO_BRACKETS: BracketsState = { visibility: 'hidden', closing: 0 };

type Placement = NonNullable<ReturnType<typeof frameAround>>;

/**
 * HUD overlay: camera status, target frame around the tracked planet and speed of the locking.
 */
export function createTargetHud({ camera, cameraRig, scene, getBodies, isWarping }: Deps) {
    const { orbitTrail } = hudConfig;
    const statusDisplay = createCameraStatus(document.getElementById('cameraStatus')!);
    const bracketsElement = document.getElementById('lockBrackets')!;
    const bracketsDisplay = createLockBrackets(bracketsElement, {
        coordinates: bracketsElement.querySelector<HTMLElement>('.bracket-label')!,
        delta: bracketsElement.querySelector<HTMLElement>('.bracket-delta')!,
        progress: bracketsElement.querySelector<HTMLElement>('.bracket-progress-fill')!,
    });

    const orbitMaterial = new THREE.LineBasicMaterial({ color: orbitTrail.color, transparent: true, opacity: orbitTrail.opacity, depthWrite: false });
    const orbitPosition = new THREE.Vector3();
    let orbitLine: THREE.LineLoop | null = null;
    let orbitBody: CelestialBody | null = null;

    /**
     * Orbit trail of the locked planet: a circle of its radius around the middle of the system. Moons do not have it.
     */
    function syncOrbit(body: CelestialBody, visible: boolean) {
        if (!visible || body.isMoon) {
            if (orbitLine) orbitLine.visible = false;
            return;
        }
        if (orbitBody !== body) {
            if (orbitLine) {
                scene.remove(orbitLine);
                orbitLine.geometry.dispose();
            }
            body.worldCenter(orbitPosition);
            const radius = Math.hypot(orbitPosition.x, orbitPosition.z);
            const points = [];
            for (let i = 0; i < orbitTrail.segments; i++) {
                const angle = (i / orbitTrail.segments) * Math.PI * 2;
                points.push(new THREE.Vector3(Math.cos(angle) * radius, orbitPosition.y, Math.sin(angle) * radius));
            }
            orbitLine = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(points), orbitMaterial);
            scene.add(orbitLine);
            orbitBody = body;
        }
        if (orbitLine) orbitLine.visible = true;
    }
    const previousPosition = new THREE.Vector3();
    const targetPosition = new THREE.Vector3();
    let previousTarget: CelestialBody | null = null;
    let speed = 0;
    let clock = 0;
    let framedBody: CelestialBody | null = null;

    /**
     * Coordinates shown in the frame; during the search they shake around the target.
     */
    function bracketCoordinates(bracketsState: { visibility: string }, body: CelestialBody, placement: Placement | null) {
        if (bracketsState.visibility !== 'searching' || !placement) return targetPosition;
        const spread = searchSpread(placement.frame.size, body.radius, placement.radius);
        const tick = Math.floor(clock * hudConfig.brackets.searchJitterRate);
        return searchCoordinates(targetPosition, spread, tick);
    }

    /**
     * Tells CSS how wide the frame of a newly selected planet is, so its name can stand next to it.
     */
    function shareFrameSize(body: CelestialBody, frameSize: number | null) {
        if (frameSize === null) framedBody = null;
        if (frameSize === null || framedBody === body) return;
        framedBody = body;
        document.documentElement.style.setProperty('--target-half', `${(frameSize / 2).toFixed(1)}px`);
    }

    /**
     * Updates the HUD for the tracked planet; called every frame when the system is ready.
     */
    function update(dt: number) {
        const body = getBodies()[cameraRig.targetIndex];
        if (!body) return;
        camera.updateMatrixWorld();
        body.worldCenter(targetPosition);
        syncOrbit(body, cameraRig.mode === 'follow' && !isWarping());

        if (previousTarget === body) {
            speed = smoothValue(speed, movementSpeed(previousPosition, targetPosition, dt), hudConfig.delta.smoothing);
        } else {
            speed = 0;
            previousTarget = body;
        }
        previousPosition.copy(targetPosition);

        statusDisplay.show(cameraStatus(cameraRig.mode, cameraRig.targetIndex));

        const bracketsState = isWarping() ? NO_BRACKETS : lockBracketsState(
            cameraRig.mode,
            cameraRig.phaseProgress,
            cameraRig.refocusing,
            hudConfig.brackets.searchClosing,
        );
        clock += dt;
        const placement = bracketsState.visibility === 'hidden' ? null : frameAround(targetPosition, body.radius, camera, bracketsState.closing, scaledHud().brackets);
        shareFrameSize(body, bracketsState.visibility === 'selected' && placement ? placement.frame.size : null);
        bracketsDisplay.show(bracketsState, placement?.frame ?? null, {
            coordinates: formatCoordinates(bracketCoordinates(bracketsState, body, placement)),
            delta: formatDelta(speed),
            progress: bracketsState.closing,
        });
    }

    return { update };
}
