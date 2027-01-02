import type { JarName } from '../../config/kitchen.ts';
import { memorize, recall } from '../../lib/memory.ts';
import { takeCensus, ticketRows } from './census.ts';
import type { TicketRow } from './census.ts';
import type { createDrops } from './drops.ts';
import { createHistory } from './history.ts';
import type { createLinkDesk } from './linkDesk.ts';
import type { PlateWorld } from './plateWorld.ts';
import { recipes } from './recipes.ts';
import type { Recipe } from './recipes.ts';
import { packWorld, unpackWorld } from './savedWorld.ts';
import type { OpenedWorld, PackedWorld } from './worldLink.ts';
import { SEEDS } from './worldLog.ts';
import type { Point, Stroke, WorldLog } from './worldLog.ts';

interface DishSnapshot {
    shape: number;
    kinds: Record<JarName, number>;
    name: string;
    note: string;
    ticket: TicketRow[];
    isServed: boolean;
    canUndo: boolean;
    accuracy: OpenedWorld['accuracy'] | null;
}

interface DishStore {
    getSnapshot: () => DishSnapshot;
    update: (patch: Partial<DishSnapshot>) => void;
}

interface DishDeps {
    simulation: PlateWorld;
    drops: Pick<ReturnType<typeof createDrops>, 'clear'>;
    linkDesk: ReturnType<typeof createLinkDesk>;
    store: DishStore;
}

/** The world on the plate: its recipe, undo history, saved copy and links. */
export type PlateDish = ReturnType<typeof createDish>;

const MEMORY_KEY = 'solaris-world';

/**
 * The world on the plate: its recipe and strokes, the undo history, saving for the next visit, and links to it.
 */
export function createDish({ simulation, drops, linkDesk, store }: DishDeps) {
    const { ground, trees, heights } = simulation;
    const history = createHistory(ground, trees);
    const plateState = { ground, trees, heights };
    let recipe: Recipe | null = null;
    let log: WorldLog | null = null;
    let isUnsaved = false;
    /** The link to the world on the plate, or null when it has to be packed again. */
    let packing: Promise<PackedWorld> | null = null;
    let hasPackFailed = false;
    let saveNumber = 0;

    /** Forgets the old link, because the world has changed. */
    function forgetPacking() {
        packing = null;
        hasPackFailed = false;
    }

    /** Puts a clean shape on the plate, and with a recipe starts to cook it. */
    function begin(shape: number, drawn: Recipe | null) {
        const seed = drawn ? Math.floor(Math.random() * SEEDS) : 0;
        log = { shape, recipe: drawn ? recipes.indexOf(drawn) : -1, seed, strokes: [] };
        forgetPacking();
        drops.clear();
        recipe = simulation.start(log, store.getSnapshot().kinds.water);
        store.update({ shape, isServed: false, accuracy: null });
        writeTicket();
    }

    /** Writes the rows of the ticket and the name of the recipe on it. */
    function writeTicket() {
        const snapshot = store.getSnapshot();
        const rows = ticketRows(takeCensus(ground), ground.waterKind, trees.placed.length);
        const isSame = rows.length === snapshot.ticket.length && rows.every(({ name, amount }, i) => name === snapshot.ticket[i].name && amount === snapshot.ticket[i].amount);
        const title = snapshot.isServed ? {} : { name: recipe?.name ?? '', note: recipe?.note ?? '' };
        store.update({ ...title, ...(isSame ? {} : { ticket: rows }) });
    }

    /** Ends everything that moves on the plate. */
    function settle() {
        simulation.finish();
        log = history.withoutEmptyStroke(log);
    }

    /** Saves the plate for Undo. Everything that moves ends first, unless a new world replaces it. */
    function remember(isReplaced = false) {
        const isCooking = isReplaced && simulation.isCooking;
        if (!isCooking) settle();
        forgetPacking();
        history.remember({ shape: store.getSnapshot().shape, recipe, log }, isCooking);
        store.update({ canUndo: true });
        isUnsaved = true;
    }

    /** Remembers the plate for the next visit. */
    function save() {
        isUnsaved = false;
        const own = ++saveNumber;
        packWorld({ shape: store.getSnapshot().shape, recipe, log }, plateState).then((text) => {
            if (own === saveNumber) memorize(MEMORY_KEY, text);
        }, console.error);
    }

    /** Saves the plate when it changed. */
    function saveIfChanged() {
        if (isUnsaved) save();
    }

    /** Saves the plate when it changed and nothing on it is moving. */
    function saveWhenStill(isPouring: boolean) {
        if (isUnsaved && !isPouring && !simulation.isMoving) save();
    }

    /** Puts the world from the last visit on the plate. */
    async function bringBack() {
        const text = recall(MEMORY_KEY);
        const opened = text && await unpackWorld(text, plateState);
        if (!opened) return;
        ({ recipe, log } = opened);
        if (!log) simulation.drain();
        store.update({ shape: opened.shape, kinds: { ...store.getSnapshot().kinds, water: ground.waterKind } });
        writeTicket();
    }

    /** Restores the plate from before the last strokes. Returns whether there was something to undo. */
    function undo() {
        if (store.getSnapshot().isServed) return false;
        const dish = history.undo();
        if (!dish) return false;
        forgetPacking();
        simulation.stop();
        drops.clear();
        ({ recipe, log } = dish);
        if (dish.isCooking && log) simulation.start(log, ground.waterKind);
        isUnsaved = true;
        store.update({ canUndo: !history.isEmpty, shape: dish.shape, accuracy: null });
        writeTicket();
        return true;
    }

    /** Saves the plate and starts to cook a recipe on its shape. */
    function cook(shape: number, drawn: Recipe) {
        remember(true);
        begin(shape, drawn);
    }

    /** Adds a stroke to the log and lets the simulation paint it. */
    function paint(stroke: Stroke, next: () => Point | null) {
        const before = log ?? { shape: 0, recipe: -1, seed: 0, strokes: [] };
        simulation.paintWith(before, stroke, next);
        if (log) log = { ...log, strokes: [...log.strokes, stroke] };
    }

    /** Puts the world from a link on the plate. The world that was there comes back with Undo. */
    async function openLinked(code: string) {
        const before = { shape: store.getSnapshot().shape, recipe, log };
        const { accuracy, ...opened } = await linkDesk.open(code, simulation, () => history.remember(before));
        forgetPacking();
        ({ recipe, log } = opened);
        store.update({ shape: opened.shape, accuracy, canUndo: true, kinds: { ...store.getSnapshot().kinds, water: ground.waterKind } });
        writeTicket();
    }

    /** Finishes everything on the plate and packs it for a link, once for every world. A served world is packed ahead, because a big one takes a few seconds. */
    function packed() {
        settle();
        if (packing) return packing;
        const attempt = linkDesk.pack({ shape: store.getSnapshot().shape, log }, simulation).catch((error) => {
            if (packing === attempt) {
                packing = null;
                hasPackFailed = true;
            }
            throw error;
        });
        packing = attempt;
        return packing;
    }

    /** Packs a served world ahead when it is still and no packing runs yet, and does not repeat after a failure. */
    function packIfReady() {
        if (hasPackFailed || packing || simulation.isMoving || !store.getSnapshot().isServed) return;
        packed().catch(console.error);
    }

    /** Notes that the plate changed, so its link and saved copy are old. */
    function markChanged() {
        forgetPacking();
        isUnsaved = true;
    }

    return {
        /** The recipe that is being cooked or was cooked, or null for a world of the visitor. */
        get recipe() { return recipe; },

        begin,
        writeTicket,
        remember,
        saveIfChanged,
        saveWhenStill,
        bringBack,
        undo,
        cook,
        paint,
        openLinked,
        packed,
        packIfReady,
        markChanged,
    };
}
