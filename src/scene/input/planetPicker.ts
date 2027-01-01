import * as THREE from 'three';
import { hud as hudConfig } from '../../config/settings.ts';
import { createHoverLabel, createTargetReticle, cursorAction, isClickGesture, pickOnScreen } from './targetReticle.ts';
import type { CursorAction } from './targetReticle.ts';
import { createScrambler } from '../../lib/scrambleText.ts';
import { scaledHud } from '../../lib/uiScale.ts';
import { frameAround, projectToScreen } from '../math.ts';
import { bodyInfo } from '../../config/info.ts';
import type { CameraRig } from '../camera/cameraRig.ts';
import type { CelestialBody } from '../world/body.ts';
import type { Engine } from '../engine.ts';

interface Deps {
    engine: Engine;
    cameraRig: CameraRig;
    getBodies: () => CelestialBody[];
    canInteract: () => boolean;
}

const CURSOR_STYLES: Record<CursorAction, string> = { target: 'crosshair', 'zoom-in': 'zoom-in', 'zoom-out': 'grab', none: '' };
const CURSOR_HINTS: Partial<Record<CursorAction, string>> = { 'zoom-in': 'Right-click to look closer', 'zoom-out': 'Drag to turn, right-click to go back' };
const MOUSE_BUTTON = { primary: 0, secondary: 2 };

/**
 * Aiming at planets with the mouse: a preview reticle under the cursor, left click selects, right click zooms in.
 * A tap with one finger selects too. A second finger on the screen cancels the choice.
 */
export function createPlanetPicker({ engine, cameraRig, getBodies, canInteract }: Deps) {
    const { renderer, camera } = engine;
    const reticleElement = document.getElementById('targetReticle')!;
    const reticle = createTargetReticle(
        reticleElement,
        { name: reticleElement.querySelector<HTMLElement>('.reticle-name')!, hint: reticleElement.querySelector<HTMLElement>('.reticle-hint')! },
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
     * Projection of a body onto the screen; null when out of the frame.
     */
    function screenPlacement(body: CelestialBody) {
        body.worldCenter(hoverPosition);
        return projectToScreen(hoverPosition, body.radius, camera);
    }

    /**
     * Planets that can be aimed at: without moons, the current target and bodies out of the frame.
     * None from close, so an accidental click on the background does not fly away from the watched planet.
     */
    function hoverCandidates() {
        if (cameraRig.isFocused()) return [];
        const candidates: { index: number; x: number; y: number; radius: number }[] = [];
        getBodies().forEach((body, index) => {
            if (body.isMoon || index === cameraRig.targetIndex) return;
            const placement = screenPlacement(body);
            if (placement) candidates.push({ index, ...placement.center, radius: placement.radius });
        });
        return candidates;
    }

    /**
     * Reticle frame around a body on the screen.
     */
    function hoverFrame(body: CelestialBody) {
        body.worldCenter(hoverPosition);
        return frameAround(hoverPosition, body.radius, camera, 1, scaledHud().hover)?.frame ?? null;
    }

    /**
     * Sets the cursor over the scene and the hint next to it.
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
     * Looks for a planet under the cursor and puts the preview reticle on it (or hides it).
     */
    function update() {
        camera.updateMatrixWorld();
        hoveredIndex = -1;
        const interactive = pointer.inside && canInteract();
        if (interactive) hoveredIndex = pickOnScreen(pointer, hoverCandidates(), scaledHud().hover);
        showCursorAction(cursorAction(cameraRig.mode, hoveredIndex >= 0, interactive));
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
     * Left click: the camera flies to the planet under the cursor, the reticle disappears.
     */
    function selectHovered() {
        if (hoveredIndex < 0 || !canInteract()) return;
        if (!cameraRig.select(hoveredIndex)) return;
        reticle.hide();
        showCursorAction('none');
    }

    /**
     * Right click: zooms in on the locked planet or zooms out (the same as the Planet Focus switch).
     */
    function toggleZoom() {
        if (canInteract()) cameraRig.setFocus(!cameraRig.isFocused());
    }

    function movePointer(event: PointerEvent) {
        pointer.x = event.clientX;
        pointer.y = event.clientY;
        pointer.inside = true;
    }

    /**
     * A tap: a finger does not hover, so it aims only now.
     */
    function selectTouched(event: PointerEvent) {
        movePointer(event);
        update();
        selectHovered();
    }

    const canvas = renderer.domElement;
    canvas.addEventListener('pointermove', movePointer);
    canvas.addEventListener('pointerleave', () => {
        pointer.inside = false;
    });
    canvas.addEventListener('pointerdown', (event) => {
        pressed = event.isPrimary ? { x: event.clientX, y: event.clientY, button: event.button } : null;
    });
    canvas.addEventListener('pointerup', (event) => {
        const isTouch = event.pointerType === 'touch';
        const { clickTolerance, tapTolerance } = scaledHud().hover;
        const clicked = isClickGesture(pressed, { x: event.clientX, y: event.clientY }, isTouch ? tapTolerance : clickTolerance);
        const button = pressed?.button;
        pressed = null;
        if (!clicked) return;
        if (isTouch) selectTouched(event);
        else if (button === MOUSE_BUTTON.primary) selectHovered();
        else if (button === MOUSE_BUTTON.secondary) toggleZoom();
    });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());

    return { update };
}
