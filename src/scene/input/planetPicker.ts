import * as THREE from 'three';
import { hud as hudConfig } from '../../config/settings.js';
import { createTargetReticle, cursorAction, isClickGesture, pickOnScreen } from '../../ui/targetReticle.js';
import { createScrambler } from '../../ui/scrambleText.js';
import { bracketFrame } from '../../ui/lockBrackets.js';
import { scaledHud } from '../../ui/uiScale.js';
import { projectToScreen } from '../projection.js';
import { bodyInfo } from '../../config/info.js';
import type { CameraRig } from '../../camera/cameraRig.js';
import type { CelestialBody } from '../../world/body.js';
import type { Engine } from '../engine.ts';
import { createHoverLabel } from './hoverLabel.ts';

type CursorAction = 'target' | 'zoom-in' | 'zoom-out' | 'none';

interface Deps {
    engine: Engine;
    cameraRig: CameraRig;
    getBodies: () => CelestialBody[];
    canInteract: () => boolean;
}

const CURSOR_STYLES: Record<CursorAction, string> = { target: 'crosshair', 'zoom-in': 'zoom-in', 'zoom-out': 'zoom-out', none: '' };
const CURSOR_HINTS: Partial<Record<CursorAction, string>> = { 'zoom-in': 'RMB // ZOOM IN', 'zoom-out': 'RMB // ZOOM OUT' };
const MOUSE_BUTTON = { primary: 0, secondary: 2 };

/**
 * Celowanie myszką w planety: podgląd celownikiem pod kursorem, klik LPM wybiera, PPM przybliża.
 */
export function createPlanetPicker({ engine, cameraRig, getBodies, canInteract }: Deps) {
    const { renderer, camera } = engine;
    const reticleElement = document.getElementById('targetReticle')!;
    const reticle = createTargetReticle(
        reticleElement,
        { name: reticleElement.querySelector<HTMLElement>('.reticle-name')! },
        createScrambler(),
        hudConfig.hover,
    );
    const cursorHint = document.getElementById('cursorHint')!;
    const hoverLabel = createHoverLabel();
    const pointer = { x: 0, y: 0, inside: false };
    let pressed: { x: number; y: number; button: number } | null = null;
    const hoverPosition = new THREE.Vector3();
    let hoveredIndex = -1;
    let shownCursorAction: CursorAction | null = null;

    /**
     * Rzut ciała na ekran; null, gdy poza kadrem.
     */
    function screenPlacement(body: CelestialBody) {
        body.worldCenter(hoverPosition);
        return projectToScreen(hoverPosition, body.radius, camera);
    }

    /**
     * Planety, w które można wycelować: bez księżyców, obecnego celu i ciał poza kadrem.
     */
    function hoverCandidates() {
        const candidates: { index: number; x: number; y: number; radius: number }[] = [];
        getBodies().forEach((body, index) => {
            if (body.isMoon || index === cameraRig.targetIndex) return;
            const placement = screenPlacement(body);
            if (placement) candidates.push({ index, ...placement.center, radius: placement.radius });
        });
        return candidates;
    }

    /**
     * Ramka celownika wokół ciała na ekranie.
     */
    function hoverFrame(body: CelestialBody) {
        const placement = screenPlacement(body);
        if (!placement) return null;
        const viewport = { width: window.innerWidth, height: window.innerHeight };
        return bracketFrame(placement.center, placement.radius, viewport, 1, scaledHud().hover);
    }

    /**
     * Ustawia kursor nad sceną i podpowiedź przy nim.
     */
    function showCursorAction(action: CursorAction) {
        if (action !== shownCursorAction) {
            shownCursorAction = action;
            renderer.domElement.style.cursor = CURSOR_STYLES[action];
            const hint = CURSOR_HINTS[action];
            if (hint) cursorHint.textContent = hint;
            cursorHint.dataset.state = hint ? 'visible' : 'hidden';
        }
        if (CURSOR_HINTS[action]) {
            cursorHint.style.transform = `translate(${pointer.x + scaledHud().hover.hintOffset}px, ${pointer.y + scaledHud().hover.hintOffset}px)`;
        }
    }

    /**
     * Szuka planety pod kursorem i ustawia na niej celownik podglądu (albo go chowa).
     */
    function update() {
        camera.updateMatrixWorld();
        hoveredIndex = -1;
        const interactive = pointer.inside && canInteract();
        if (interactive) hoveredIndex = pickOnScreen(pointer, hoverCandidates(), scaledHud().hover);
        showCursorAction(cursorAction(cameraRig.mode, hoveredIndex >= 0, interactive) as CursorAction);
        if (hoveredIndex < 0) {
            hoverLabel.clear();
            reticle.hide();
            return;
        }
        const body = getBodies()[hoveredIndex];
        const frame = hoverFrame(body);
        if (!frame) {
            reticle.hide();
            return;
        }
        reticle.hover(frame, hoverLabel.labelFor(body.id, bodyInfo[body.id].name));
    }

    /**
     * LPM: kamera leci do planety pod kursorem, celownik znika.
     */
    function selectHovered() {
        if (hoveredIndex < 0 || !canInteract()) return;
        if (!cameraRig.select(hoveredIndex)) return;
        reticle.hide();
        showCursorAction('none');
    }

    /**
     * PPM: przybliża zalockowaną planetę albo oddala (to samo co przełącznik Planet Focus).
     */
    function toggleZoom() {
        if (canInteract()) cameraRig.setFocus(!cameraRig.isFocused());
    }

    const canvas = renderer.domElement;
    canvas.addEventListener('pointermove', (event) => {
        pointer.x = event.clientX;
        pointer.y = event.clientY;
        pointer.inside = true;
    });
    canvas.addEventListener('pointerleave', () => {
        pointer.inside = false;
    });
    canvas.addEventListener('pointerdown', (event) => {
        pressed = { x: event.clientX, y: event.clientY, button: event.button };
    });
    canvas.addEventListener('pointerup', (event) => {
        const clicked = isClickGesture(pressed, { x: event.clientX, y: event.clientY }, scaledHud().hover.clickTolerance);
        const button = pressed?.button;
        pressed = null;
        if (!clicked) return;
        if (button === MOUSE_BUTTON.primary) selectHovered();
        else if (button === MOUSE_BUTTON.secondary) toggleZoom();
    });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());

    return { update };
}
