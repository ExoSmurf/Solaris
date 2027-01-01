import { vi } from 'vitest';
import { createStore } from '../../src/lib/store.ts';
import type { SolarScene, SolarSnapshot } from '../../src/scene/createSolarScene.ts';

/** Fake 3D scene for component tests: the state changes through `update`, and the commands are tracked. */
export function fakeScene(patch: Partial<SolarSnapshot> = {}) {
    const store = createStore<SolarSnapshot>({
        solarNo: 1,
        targetIndex: 0,
        bodyId: 'sun',
        mode: 'overview',
        isBusy: false,
        isWarping: false,
        isBetweenSystems: false,
        skyIndex: 0,
        lowQuality: false,
        isVisitorShown: false,
        isAway: false,
        hasCity: true,
        hasNoCity: false,
        hasCourier: false,
        loadedIds: [],
        isLoaded: true,
        hasError: false,
        ...patch,
    });
    const commands = { getCourier: vi.fn(() => null), enter: vi.fn(), enterCity: vi.fn(), setCovered: vi.fn(), select: vi.fn(), next: vi.fn(), previous: vi.fn(), showOverview: vi.fn(), showStars: vi.fn(), nextSolar: vi.fn(), setFocus: vi.fn(), setLowQuality: vi.fn(), flashStars: vi.fn(), flyTo: vi.fn(), showRender: vi.fn(), showVisitor: vi.fn(), showReview: vi.fn(), showCity: vi.fn(), mappedPart: vi.fn(() => 0.42) };
    const scene = { subscribe: store.subscribe, getSnapshot: store.getSnapshot, ...commands } as unknown as SolarScene;
    return { scene, update: store.update, ...commands };
}
