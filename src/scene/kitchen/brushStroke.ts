import type { JarName, ShapingTool, Tool } from '../../config/kitchen.ts';
import { columnOf, rowOf } from './ground.ts';
import type { Ground } from './ground.ts';
import type { PlateDish } from './kitchenDish.ts';
import type { createKitchenCamera } from './kitchenCamera.ts';
import type { PlateWorld } from './plateWorld.ts';
import type { createBrushRing } from './stage.ts';
import { brushNumber } from './worldLog.ts';
import type { Point, Stroke } from './worldLog.ts';

interface BrushSnapshot {
    tool: Tool;
    kinds: Record<JarName, number>;
    size: number;
    isServed: boolean;
}

interface BrushStore {
    getSnapshot: () => BrushSnapshot;
    update: (patch: Partial<{ hasPoured: boolean }>) => void;
}

interface StrokeDeps {
    store: BrushStore;
    ground: Pick<Ground, 'surface'>;
    simulation: Pick<PlateWorld, 'paintWith' | 'isPainting'>;
    camera: Pick<ReturnType<typeof createKitchenCamera>, 'pick'>;
    ring: Pick<ReturnType<typeof createBrushRing>, 'mesh' | 'lay'>;
    dish: Pick<PlateDish, 'paint' | 'remember'>;
    /** Whether the visitor is at the plate of the kitchen. */
    isThere: () => boolean;
    /** Whether the kitchen is open over the plate. */
    isOpen: () => boolean;
}

/** Whether a tool shapes the ground instead of placing blocks. */
export const isShaping = (tool: Tool): tool is ShapingTool => tool === 'raise' || tool === 'dig' || tool === 'smooth';

/**
 * The pointer and the stroke on the plate: where the brush aims, which ground it covers, and when a press starts to paint.
 */
export function createBrushStroke({ store, ground, simulation, camera, ring, dish, isThere, isOpen }: StrokeDeps) {
    let isPouring = false;
    let pouringLevel = 0;
    let pointer: { x: number; y: number } | null = null;
    let aim = -1;

    /** The place under the mouse for the next point of the stroke, or null when the stroke is over. */
    function nextPoint(): Point | null {
        return isPouring && aim >= 0 ? [columnOf(aim) >> 1, rowOf(aim) >> 1] : null;
    }

    function start() {
        const first = nextPoint();
        if (!first) return;
        const { tool, kinds, size } = store.getSnapshot();
        const stroke: Stroke = { brush: brushNumber(tool, tool in kinds ? kinds[tool as JarName] : 0), size, points: [first] };
        dish.paint(stroke, nextPoint);
    }

    /** Moves the aim to the cell under the pointer and keeps the stroke going while the mouse is down. */
    function move() {
        const { tool, size, isServed } = store.getSnapshot();
        const canCook = isThere() && isOpen() && !isServed;
        if (!canCook || !pointer) {
            aim = -1;
        } else if (isPouring && isShaping(tool) && aim >= 0) {
            const under = camera.pick(pointer.x, pointer.y, pouringLevel);
            if (under >= 0) aim = under;
        } else {
            aim = camera.pick(pointer.x, pointer.y);
        }
        ring.mesh.visible = aim >= 0;
        if (aim < 0) return;
        ring.lay(aim, size);
        if (!isPouring) return;
        if (!simulation.isPainting) start();
        store.update({ hasPoured: true });
    }

    /** Listens to the pointer over this element. Returns the function that stops it. */
    function attach(surface: HTMLElement) {
        const listeners = new AbortController();
        const { signal } = listeners;
        const point = ({ clientX, clientY }: PointerEvent) => { pointer = { x: clientX, y: clientY }; };
        surface.addEventListener('pointermove', point, { signal });
        surface.addEventListener('pointerleave', () => { if (!isPouring) pointer = null; }, { signal });
        surface.addEventListener('contextmenu', (event) => event.preventDefault(), { signal });
        surface.addEventListener('pointerdown', (event) => {
            point(event);
            if (event.button !== 0 || !isThere() || store.getSnapshot().isServed) return;
            aim = camera.pick(event.clientX, event.clientY);
            if (aim < 0) return;
            dish.remember();
            pouringLevel = ground.surface(aim);
            isPouring = true;
        }, { signal });
        for (const name of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(name, () => { isPouring = false; }, { signal });
        return () => {
            listeners.abort();
            isPouring = false;
        };
    }

    return {
        /** Whether the mouse button is down and the stroke is being painted. */
        get isPouring() { return isPouring; },

        /** Last place of the mouse over the plate, or null when it left. */
        get pointer() { return pointer; },

        attach,
        move,

        /** Ends the stroke without putting the pointer away. */
        stop() {
            isPouring = false;
        },

        /** Ends the stroke and forgets the pointer. */
        leave() {
            isPouring = false;
            pointer = null;
        },

        /** Hides the brush ring when the plate is not open. */
        hideRing() {
            ring.mesh.visible = false;
        },
    };
}
