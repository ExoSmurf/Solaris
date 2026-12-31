import { hud } from '../config/settings.ts';
import { viewportSize } from './viewport.ts';

/** Size of the design to which the whole interface is scaled (the same layout in every resolution). */
const DESIGN_WIDTH = 1666.67;
const DESIGN_HEIGHT = 937.5;

/**
 * Scale factor of the interface: how many CSS pixels one design unit has.
 * The same value as --u in tokens.css, so the HUD and CSS scale together.
 */
export function uiScale() {
    return Math.min(viewportSize().width / DESIGN_WIDTH, viewportSize().height / DESIGN_HEIGHT);
}

/**
 * HUD configuration with the values in pixels, scaled to the current scale of the interface.
 * @returns settings of the frame and the reticle
 */
export function scaledHud() {
    const s = uiScale();
    return {
        brackets: { ...hud.brackets, minSize: hud.brackets.minSize * s },
        hover: {
            ...hud.hover,
            minSize: hud.hover.minSize * s,
            minHitRadius: hud.hover.minHitRadius * s,
            clickTolerance: hud.hover.clickTolerance * s,
            tapTolerance: hud.hover.tapTolerance * s,
            hintOffset: hud.hover.hintOffset * s,
        },
    };
}
