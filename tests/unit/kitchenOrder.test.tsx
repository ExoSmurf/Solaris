/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/ui/kitchen/useGuide.ts', () => ({
    useGuide: () => ({ text: '', learn: vi.fn(), poke: vi.fn() }),
}));
vi.mock('../../src/scene/kitchen/picture.ts', () => ({ takePicture: vi.fn() }));

import { takePicture } from '../../src/scene/kitchen/picture.ts';
import { createKitchenShow } from '../../src/scene/kitchen/kitchenShow.ts';
import { Kitchen } from '../../src/ui/kitchen/Kitchen.tsx';
import type { Kitchen as KitchenScene } from '../../src/scene/kitchen/createKitchen.ts';

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe('Kitchen order errors', () => {
    it('shows a message when ordering fails instead of leaving a rejected promise', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const snapshot = {
            tool: 'grass' as const,
            kinds: { grass: 0, sand: 0, snow: 0, rock: 0, water: 0, lava: 0, trees: 0 },
            size: 1,
            shape: 0,
            name: 'Test world',
            note: 'A test world',
            ticket: [],
            isReady: true,
            isServed: true,
            canUndo: false,
            hasPoured: true,
            hasTurned: true,
            isGuideAway: false,
            accuracy: null,
        };
        const kitchen = {
            subscribe: () => () => {},
            getSnapshot: () => snapshot,
            attach: () => () => {},
            order: vi.fn(() => Promise.reject(new Error('no world'))),
            share: vi.fn(),
            serve: vi.fn(),
            goOnCooking: vi.fn(),
            setTool: vi.fn(),
            setSize: vi.fn(),
            setShape: vi.fn(),
            startOver: vi.fn(),
            surprise: vi.fn(),
            surpriseHere: vi.fn(),
            undo: vi.fn(),
            heights: [],
            look: vi.fn(),
            poke: vi.fn(),
        } as unknown as KitchenScene;
        render(<Kitchen kitchen={kitchen} onOrder={vi.fn()} />);
        fireEvent.click(screen.getByRole('button', { name: 'Add to my brief' }));
        expect(await screen.findByText('Could not add the world. Try again.')).toBeTruthy();
    });

    it('puts back the things it hid when taking the picture fails', async () => {
        const miniature = { mesh: { visible: false }, build: vi.fn() };
        const glow = { group: { visible: true }, setPower: vi.fn() };
        const ring = { mesh: { visible: true } };
        const drops = { group: { visible: true } };
        const props = { land: vi.fn(), draw: () => false, isFalling: false };
        const groundMesh = { draw: () => false };
        const journey = { way: 0, solid: 0, detail: 1 };
        const simulation = { ground: { tallest: 0 }, trees: {}, finish: vi.fn() };
        const deps = {
            renderer: { shadowMap: { needsUpdate: false } },
            city: { cutSketch: vi.fn() },
            journey,
            camera: { camera: { position: {} }, middle: {} },
            root: {},
            world: {},
            miniature,
            plateModel: {},
            drops,
            glow,
            ring,
            lights: { follow: vi.fn() },
            groundMesh,
            props,
            simulation,
            store: { getSnapshot: () => ({ shape: 0, name: 'Test world' }) },
            packed: vi.fn(async () => ({ code: 'CODE', isExact: true })),
        };
        const show = createKitchenShow(deps as unknown as Parameters<typeof createKitchenShow>[0]);
        vi.mocked(takePicture).mockImplementationOnce(() => {
            throw new Error('render failed');
        });
        await expect(show.order()).rejects.toThrow('render failed');
        expect(miniature.mesh.visible).toBe(false);
        expect(glow.group.visible).toBe(true);
        expect(ring.mesh.visible).toBe(true);
        expect(drops.group.visible).toBe(true);
    });
});
