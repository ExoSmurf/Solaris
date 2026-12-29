/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { systems } from '../../src/config/systems.ts';
import { openDialogWithHistory } from '../../src/ui/dialog/dialogHistory.ts';
import { EntryScreen } from '../../src/ui/entry/EntryScreen.tsx';
import { fakeScene } from './fakeScene.ts';

vi.mock('../../src/ui/dialog/dialogHistory.ts', () => ({ openDialogWithHistory: vi.fn() }));

const ids = [...systems.sun.bodies, ...systems.blackhole.bodies].map(({ id }) => id);

function setup(loadedIds: string[] = [], isLoaded = false) {
    const fake = fakeScene({ loadedIds, isLoaded });
    const onStart = vi.fn();
    const view = render(<EntryScreen scene={fake.scene} isStarted={false} onStart={onStart} />);
    const width = () => parseFloat(view.container.querySelector<HTMLElement>('.entry-bar div')!.style.width);
    return { ...fake, ...view, onStart, width };
}

describe('EntryScreen', () => {
    beforeEach(() => vi.clearAllMocks());
    afterEach(cleanup);

    it('shows a preview of every planet from the bar, without moons', () => {
        const { container } = setup();
        const previews = [...container.querySelectorAll('img')].map((img) => img.getAttribute('src'));
        expect(previews).toHaveLength(11);
        expect(previews.some((src) => src!.includes('undefined'))).toBe(false);
    });

    it('lights up loaded planets and names the first one still loading', () => {
        const { container } = setup(['sun', 'earth']);
        const classes = [...container.querySelectorAll('img')].map((img) => img.className);
        expect(classes.slice(0, 4)).toEqual(['ready', 'loading', 'ready', '']);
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
        fireEvent.click(screen.getByRole('button', { name: 'Contact' }));
        expect(vi.mocked(openDialogWithHistory).mock.calls).toEqual([['masterGalleryDialog'], ['contactDialog']]);
    });
});
