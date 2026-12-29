import * as THREE from 'three';
import { hud as hudConfig } from '../../config/settings.ts';
import { cameraStatus, createCameraStatus } from '../../ui/cameraStatus.ts';
import {
    bracketFrame,
    createLockBrackets,
    formatCoordinates,
    formatDelta,
    lockBracketsState,
    movementSpeed,
    searchCoordinates,
    searchSpread,
    smoothValue,
} from '../../ui/lockBrackets.ts';
import { scaledHud } from '../../ui/uiScale.ts';
import { projectToScreen } from '../projection.ts';
import type { CameraRig } from '../../camera/cameraRig.ts';
import type { CelestialBody } from '../../world/body.ts';

interface Deps {
    camera: THREE.PerspectiveCamera;
    cameraRig: CameraRig;
    scene: THREE.Scene;
    getBodies: () => CelestialBody[];
}

type Placement = { frame: ReturnType<typeof bracketFrame>; pixelRadius: number };

/**
 * Nakładka HUD: status kamery, ramka celu wokół śledzonej planety i prędkość namierzania.
 */
export function createTargetHud({ camera, cameraRig, scene, getBodies }: Deps) {
    const statusDisplay = createCameraStatus(document.getElementById('cameraStatus')!);
    const bracketsElement = document.getElementById('lockBrackets')!;
    const bracketsDisplay = createLockBrackets(bracketsElement, {
        coordinates: bracketsElement.querySelector<HTMLElement>('.bracket-label')!,
        delta: bracketsElement.querySelector<HTMLElement>('.bracket-delta')!,
        progress: bracketsElement.querySelector<HTMLElement>('.bracket-progress-fill')!,
    });

    const ringElement = document.getElementById('container')!;
    const arrowElement = document.getElementById('arrow')!;
    const orbitMaterial = new THREE.LineBasicMaterial({ color: 0xa259ff, transparent: true, opacity: 0.45, depthWrite: false });
    const orbitPosition = new THREE.Vector3();
    let orbitLine: THREE.LineLoop | null = null;
    let orbitBody: CelestialBody | null = null;

    /**
     * Ślad orbity zablokowanej planety: okrąg o jej promieniu wokół Słońca. Ciała-księżyce go nie mają.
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
            for (let i = 0; i < 160; i++) {
                const angle = (i / 160) * Math.PI * 2;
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

    /**
     * Ramka celu wokół ciała; null, gdy ciało jest poza kadrem.
     */
    function bracketPlacement(body: CelestialBody, closing: number): Placement | null {
        const placement = projectToScreen(targetPosition, body.radius, camera);
        if (!placement) return null;
        const viewport = { width: window.innerWidth, height: window.innerHeight };
        return {
            frame: bracketFrame(placement.center, placement.radius, viewport, closing, scaledHud().brackets),
            pixelRadius: placement.radius,
        };
    }

    /**
     * Współrzędne pokazywane w ramce; podczas szukania drgają wokół celu.
     */
    function bracketCoordinates(bracketsState: { visibility: string }, body: CelestialBody, placement: Placement | null) {
        if (bracketsState.visibility !== 'searching' || !placement) return targetPosition;
        const spread = searchSpread(placement.frame.size, body.radius, placement.pixelRadius);
        const tick = Math.floor(clock * hudConfig.brackets.searchJitterRate);
        return searchCoordinates(targetPosition, spread, tick);
    }

    /**
     * Ustawia pierścień ze strzałkami na środku planety, w rozmiarze jej zamkniętej ramki.
     */
    function placeRing(body: CelestialBody) {
        const placement = projectToScreen(targetPosition, body.radius, camera);
        if (!placement) return;
        const viewport = { width: window.innerWidth, height: window.innerHeight };
        const frame = bracketFrame(placement.center, placement.radius, viewport, 1, scaledHud().brackets);
        ringElement.style.transform = `translate(${placement.center.x.toFixed(1)}px, ${placement.center.y.toFixed(1)}px)`;
        arrowElement.style.height = `${frame.size.toFixed(1)}px`;
    }

    /**
     * Aktualizuje HUD dla śledzonej planety; wołane co klatkę, gdy układ jest gotowy.
     */
    function update(dt: number) {
        const body = getBodies()[cameraRig.targetIndex];
        if (!body) return;
        camera.updateMatrixWorld();
        body.worldCenter(targetPosition);
        ringElement.style.display = cameraRig.mode === 'focused' ? 'block' : 'none';
        placeRing(body);
        syncOrbit(body, cameraRig.mode === 'focused');

        if (previousTarget === body) {
            speed = smoothValue(speed, movementSpeed(previousPosition, targetPosition, dt), hudConfig.delta.smoothing);
        } else {
            speed = 0;
            previousTarget = body;
        }
        previousPosition.copy(targetPosition);

        statusDisplay.show(cameraStatus(cameraRig.mode, cameraRig.targetIndex));

        const bracketsState = lockBracketsState(
            cameraRig.mode,
            cameraRig.phaseProgress,
            cameraRig.refocusing,
            hudConfig.brackets.searchClosing,
        );
        clock += dt;
        const placement = bracketsState.visibility === 'hidden' ? null : bracketPlacement(body, bracketsState.closing);
        bracketsDisplay.show(bracketsState, placement?.frame ?? null, {
            coordinates: formatCoordinates(bracketCoordinates(bracketsState, body, placement)),
            delta: formatDelta(speed),
            progress: bracketsState.closing,
        });
    }

    return { update };
}
