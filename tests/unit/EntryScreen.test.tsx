/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { earthPieces } from '../../src/config/earthPieces.ts';
import { systems } from '../../src/config/systems.ts';
import { openDialogWithHistory } from '../../src/ui/dialog/dialogHistory.ts';
import { EntryScreen } from '../../src/ui/entry/EntryScreen.tsx';
import { fakeScene } from './fakeScene.ts';

vi.mock('../../src/ui/dialog/dialogHistory.ts', () => ({ openDialogWithHistory: vi.fn() }));

const animate = vi.fn<Element['animate']>();
const ids = [...systems.sun.bodies, ...systems.blackhole.bodies].map(({ id }) => id);

function setup(loadedIds: string[] = [], isLoaded = false) {
    const fake = fakeScene({ loadedIds, isLoaded });
    const onStart = vi.fn();
    const view = render(<EntryScreen scene={fake.scene} isStarted={false} onStart={onStart} />);
    const width = () => 100 + parseFloat(view.container.querySelector<HTMLElement>('.entry-bar div')!.style.transform.replace('translateX(', ''));
    return { ...fake, ...view, onStart, width };
}

describe('EntryScreen', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        Element.prototype.animate = animate;
    });
    afterEach(cleanup);

    it('names the first planet that is still loading', () => {
        setup(['sun', 'earth']);
        expect(screen.getByText(`Loading Venus 2 / ${ids.length}`)).toBeTruthy();
    });

    it('the bar only grows and is full only when everything is ready', () => {
        const { update, width } = setup();
        const widths = [width()];
        ids.forEach((_, i) => {
            act(() => update({ loadedIds: ids.slice(0, i + 1) }));
            widths.push(width());
        });
        expect(widths).toEqual([...widths].sort((a, b) => a - b));
        expect(widths.at(-1)).toBeLessThan(100);
        expect(screen.getByText('Preparing the view')).toBeTruthy();
        act(() => update({ isLoaded: true }));
        expect(width()).toBe(100);
    });

    it('every piece of Earth lands once, and the whole planet comes last', () => {
        const { update } = setup();
        expect(animate).not.toHaveBeenCalled();
        act(() => update({ loadedIds: ids.slice(0, 6) }));
        const half = animate.mock.calls.length;
        expect(half).toBeGreaterThan(0);
        act(() => update({ loadedIds: ids, isLoaded: true }));
        const played = animate.mock.contexts;
        expect(played.length).toBeGreaterThan(half);
        expect(new Set(played).size).toBe(played.length);
        expect(played).toHaveLength(earthPieces.length - 1);
        const ends = animate.mock.calls.map(([, options]) => (options as KeyframeAnimationOptions).delay!);
        expect(Math.max(...ends)).toBe(ends.at(-1));
    });

    it('Start works only after loading', () => {
        const { update, onStart } = setup();
        const start = screen.getByRole<HTMLButtonElement>('button', { name: 'Start' });
        expect(start.disabled).toBe(true);
        fireEvent.click(start);
        expect(onStart).not.toHaveBeenCalled();
        act(() => update({ loadedIds: ids, isLoaded: true }));
        fireEvent.click(start);
        expect(onStart).toHaveBeenCalledTimes(1);
    });

    it('Gallery and Contact work while the planets are loading', () => {
        setup();
        fireEvent.click(screen.getByRole('button', { name: 'Gallery' }));
        fireEvent.click(screen.getByRole('button', { name: 'Commission' }));
        expect(vi.mocked(openDialogWithHistory).mock.calls).toEqual([['galleryDialog'], ['commissionDialog']]);
    });
});
