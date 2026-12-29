/** @vitest-environment jsdom */
import { StrictMode } from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ScanToast } from '../../src/ui/toast/ScanToast.tsx';
import { fakeScene } from './fakeScene.ts';

const ALL_BUT_NEPTUNE = ['venus', 'earth', 'saturn', 'pluto', 'pyrox', 'mirethul', 'aerolith', 'skarnis'];

function renderToast() {
    const fake = fakeScene();
    const { container, unmount } = render(<StrictMode><ScanToast scene={fake.scene} /></StrictMode>);
    const toast = container.querySelector<HTMLElement>('#eggToast')!;
    const visit = (...ids: string[]) => act(() => ids.forEach((bodyId) => fake.update({ bodyId })));
    return { ...fake, toast, visit, unmount };
}

beforeEach(() => vi.useFakeTimers());

afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

describe('ScanToast', () => {
    it('stays hidden until the last planet is visited', () => {
        const { toast, visit, flashStars } = renderToast();
        expect(toast.dataset.state).toBe('hidden');
        visit(...ALL_BUT_NEPTUNE);
        expect(toast.dataset.state).toBe('hidden');
        expect(flashStars).not.toHaveBeenCalled();
    });

    it('shows the message and flashes the stars, without needing the sun, the black hole or a moon', () => {
        const { toast, visit, flashStars } = renderToast();
        visit(...ALL_BUT_NEPTUNE, 'neptune');
        expect(toast.dataset.state).toBe('visible');
        expect(screen.getByText('ALL SYSTEMS SCANNED')).toBe(toast);
        expect(flashStars).toHaveBeenCalledTimes(1);
    });

    it('hides after 2.6 seconds and never comes back', () => {
        const { toast, visit, flashStars } = renderToast();
        visit(...ALL_BUT_NEPTUNE, 'neptune');
        act(() => vi.advanceTimersByTime(2599));
        expect(toast.dataset.state).toBe('visible');
        act(() => vi.advanceTimersByTime(1));
        expect(toast.dataset.state).toBe('hidden');
        visit('venus', 'neptune');
        expect(toast.dataset.state).toBe('hidden');
        expect(flashStars).toHaveBeenCalledTimes(1);
    });

    it('cleans up after itself when removed', () => {
        const { visit, unmount, flashStars } = renderToast();
        visit(...ALL_BUT_NEPTUNE);
        unmount();
        visit('neptune');
        expect(flashStars).not.toHaveBeenCalled();
        expect(vi.getTimerCount()).toBe(0);
    });
});
