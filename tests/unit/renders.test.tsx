/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bodyInfo } from '../../src/config/info.ts';
import { rendersOf } from '../../src/lib/renders.ts';
import { closeTopDialog, isDialogOpen, openDialogWithHistory } from '../../src/ui/dialog/dialogHistory.ts';
import { Gallery } from '../../src/ui/gallery/Gallery.tsx';
import { coreLayout } from '../../src/ui/planet/coreLayout.ts';
import { planetFacts } from '../../src/ui/planet/planetFacts.ts';
import { PlanetPanel } from '../../src/ui/planet/PlanetPanel.tsx';
import { fakeScene } from './fakeScene.ts';

vi.mock('../../src/ui/dialog/dialogHistory.ts', () => ({ openDialogWithHistory: vi.fn(), closeTopDialog: vi.fn(), syncClosedDialog: vi.fn(), hasOpenDialog: () => false, isDialogOpen: vi.fn(() => false), subscribeToDialogs: () => () => {} }));

const loading: { src: string; onload: (() => void) | null }[] = [];
const button = (name: string | RegExp) => screen.getByRole('button', { name, hidden: true });
const earth = rendersOf('earth');

beforeEach(() => {
    loading.length = 0;
    vi.stubGlobal('Image', class {
        src = '';
        onload = null;
        constructor() {
            loading.push(this);
        }
    });
});

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.mocked(isDialogOpen).mockReturnValue(false);
    history.replaceState(null, '', '/');
    vi.unstubAllGlobals();
});

describe('planetFacts', () => {
    it('gives plain lines without labels and tags from the config', () => {
        const facts = Object.fromEntries(planetFacts(bodyInfo.earth));
        expect(facts['Orbital period']).toBe('365.25 days');
        expect(facts.Resources).toBe('Diamonds, Soils, Velvetvine*, Redstone');
        for (const planet of Object.values(bodyInfo)) expect(planetFacts(planet).flat().join()).not.toMatch(/<|&nbsp;/);
    });
});

describe('coreLayout', () => {
    it.each([
        [1, 1, 1, 1 / 5, true],
        [4, 1, 4, 1 / 5, true],
        [5, 1, 5, 1 / 5, false],
        [6, 1, 6, 1 / 6, false],
        [8, 1, 8, 1 / 8, false],
        [9, 2, 5, 1 / 5, true],
        [10, 2, 5, 1 / 5, false],
        [15, 2, 8, 1 / 8, true],
        [16, 2, 8, 1 / 8, false],
        [17, 2, 9, 1 / 8, true],
        [500, 2, 250, 1 / 8, false],
    ])('%i renders: %i column(s), %i rows', (count, columns, rows, height, hasGap) => {
        expect(coreLayout(count)).toEqual({ columns, rows, height, hasGap });
    });

    it('every number of renders fits in the grid and keeps layers between 1/8 and 1/5', () => {
        for (let count = 1; count <= 100; count++) {
            const { columns, rows, height } = coreLayout(count);
            expect(columns * rows).toBeGreaterThanOrEqual(count);
            expect(columns * rows - count).toBeLessThan(columns);
            expect(height).toBeGreaterThanOrEqual(1 / 8);
            expect(height).toBeLessThanOrEqual(1 / 5);
            if (count <= 16) expect(rows * height).toBeLessThanOrEqual(1 + 1e-9);
        }
    });

    it.each([0, -3, 0.4, NaN, Infinity, -Infinity])('strange count %d gives the layout of one layer', (count) => {
        expect(coreLayout(count)).toEqual(coreLayout(1));
    });

    it('a fraction does not make an extra layer', () => {
        expect(coreLayout(8.9)).toEqual(coreLayout(8));
    });
});

describe('PlanetPanel', () => {
    function renderPanel(bodyId = 'earth') {
        const fake = fakeScene({ mode: 'focused', bodyId, targetIndex: 2 });
        const onLike = vi.fn();
        render(<PlanetPanel scene={fake.scene} references={[]} onLike={onLike} onCommission={() => {}} onVisit={() => {}} />);
        return { ...fake, onLike };
    }

    it('turns the planet to the render chosen in the core, on the planet or with the keyboard', () => {
        const { showRender, onLike } = renderPanel();
        expect(showRender).toHaveBeenLastCalledWith(0);
        fireEvent.click(button('Render 3'));
        expect(showRender).toHaveBeenLastCalledWith(2);
        fireEvent.click(button('Go to render 8'));
        expect(showRender).toHaveBeenLastCalledWith(7);
        fireEvent.keyDown(document.body, { key: 'ArrowDown' });
        expect(showRender).toHaveBeenLastCalledWith(0);
        fireEvent.keyDown(document.body, { key: 'ArrowUp' });
        fireEvent.click(button('I want one like this'));
        expect(onLike).toHaveBeenCalledWith(earth[7]);
    });

    it('leaves the shortcuts of the browser alone, also in the full size', () => {
        render(<PlanetPanel scene={fakeScene({ targetIndex: 2, bodyId: 'earth', mode: 'focused' }).scene} references={[]} onLike={() => {}} onCommission={() => {}} onVisit={() => {}} />);
        fireEvent.keyDown(document.body, { key: 'ArrowDown', altKey: true });
        fireEvent.keyDown(document.body, { key: 'Enter', ctrlKey: true });
        expect(openDialogWithHistory).not.toHaveBeenCalled();
        fireEvent.click(button('Full size'));
        expect(fireEvent.keyDown(button('Next render'), { key: 'ArrowLeft', altKey: true })).toBe(true);
        expect(document.getElementById('planetViewer')!.textContent).toContain(`1 / ${earth.length}`);
    });

    it('opens the full size and keeps the render chosen there', () => {
        const { showRender } = renderPanel();
        fireEvent.click(button('Full size'));
        expect(openDialogWithHistory).toHaveBeenCalledWith('planetViewer');
        fireEvent.click(button('Next render'));
        expect(showRender).toHaveBeenLastCalledWith(1);
        expect(button('Open render 2 of 8 in full size')).toBeTruthy();
    });

    it('opens the render from the address, over the address of the planet', () => {
        history.replaceState(null, '', '/earth/forest-cliffs-fallen-trunks?test');
        const { showRender } = renderPanel();
        expect(showRender).toHaveBeenLastCalledWith(2);
        expect(openDialogWithHistory).toHaveBeenCalledWith('planetViewer');
        expect(location.pathname + location.search).toBe('/earth?test');
    });

    it('while the full size is open, the address is the one of the shown render', () => {
        vi.mocked(isDialogOpen).mockReturnValue(true);
        renderPanel();
        fireEvent.click(button('Full size'));
        expect(location.pathname).toBe(`/${earth[0].address}`);
        const entries = history.length;
        fireEvent.click(button('Next render'));
        expect(location.pathname).toBe(`/${earth[1].address}`);
        expect(history.length).toBe(entries);
    });

    it('copies the link of the shown render', async () => {
        const writeText = vi.fn(async () => {});
        vi.stubGlobal('navigator', { clipboard: { writeText } });
        renderPanel();
        fireEvent.click(button('Full size'));
        fireEvent.click(button('Copy link'));
        expect(await screen.findByText('Copied')).toBeTruthy();
        expect(writeText).toHaveBeenCalledWith(`${location.origin}/${earth[0].address}`);
    });

    it('shows the high resolution version in the panel when it is ready', () => {
        renderPanel();
        const photo = button('Open render 1 of 8 in full size');
        expect(photo.style.backgroundImage).toContain(earth[0].src);
        act(() => loading.at(-1)!.onload?.());
        expect(photo.style.backgroundImage).toContain(earth[0].src.replace('.webp', '-hd.webp'));
    });

    it('opens the full size of the only render of a planet, without a film strip', () => {
        renderPanel('pluto');
        fireEvent.click(button('Full size'));
        expect(screen.getByAltText(/^Pluto, render 1 of 1:/)).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Next render', hidden: true })).toBeNull();
    });

    it('swaps the render for the full story and back', () => {
        renderPanel();
        fireEvent.click(button('Read the full story'));
        expect(screen.getByText('9,120 Blocks')).toBeTruthy();
        expect(screen.queryByRole('button', { name: /in full size/ })).toBeNull();
        fireEvent.click(button('Back to the render'));
        expect(button(/in full size/)).toBeTruthy();
    });

    it('invites to commission a planet without renders', () => {
        renderPanel('saturn');
        expect(screen.getByText(/^No renders yet/)).toBeTruthy();
        expect(screen.getByText('42% mapped')).toBeTruthy();
        expect(screen.getByText('Scan failed')).toBeTruthy();
        expect(screen.queryByRole('region', { name: 'Story of Saturn' })).toBeNull();
        fireEvent.click(button('Read more'));
        expect(screen.getByText('Diameter')).toBeTruthy();
        expect(screen.getByRole('region', { name: 'Story of Saturn' })).toBeTruthy();
        fireEvent.click(button('Commission a world'));
        expect(openDialogWithHistory).toHaveBeenCalledWith('commissionDialog');
    });

    it('loads the images of the planet while the camera is locking in', () => {
        const { update } = renderPanel();
        loading.length = 0;
        act(() => update({ mode: 'focusLock', bodyId: 'venus' }));
        expect(loading.map(({ src }) => src)).toEqual(rendersOf('venus').map(({ src }) => src));
    });
});

describe('Gallery', () => {
    it('groups all renders by world and opens one of them', () => {
        const onLike = vi.fn();
        render(<Gallery references={[]} onLike={onLike} onCommission={() => {}} />);
        expect(screen.getAllByRole('button', { name: /^Open .+ render/, hidden: true })).toHaveLength(16);
        fireEvent.click(button('Open Earth, render 3 of 8'));
        expect(openDialogWithHistory).toHaveBeenCalledWith('galleryViewer');
        fireEvent.keyDown(button('Next render'), { key: 'ArrowRight' });
        fireEvent.click(button('I want one like this'));
        expect(onLike).toHaveBeenCalledWith(earth[3]);
    });

    it('shows the high resolution version when it is ready, and never a late one of another render', () => {
        render(<Gallery references={[]} onLike={() => {}} onCommission={() => {}} />);
        fireEvent.click(button('Open Earth, render 1 of 8'));
        const first = loading[0];
        fireEvent.click(button('Next render'));
        act(() => first.onload?.());
        const image = screen.getByAltText<HTMLImageElement>(/^Earth, render 2 of 8:/);
        expect(image.getAttribute('src')).toBe(earth[1].src);
        act(() => loading[1].onload?.());
        expect(image.getAttribute('src')).toBe(earth[1].src.replace('.webp', '-hd.webp'));
    });

    it('flies to a world only after the start', () => {
        const onFlyTo = vi.fn();
        const { rerender } = render(<Gallery references={[]} onLike={() => {}} onCommission={() => {}} />);
        expect(screen.queryByText('Fly there')).toBeNull();
        rerender(<Gallery references={[]} onLike={() => {}} onCommission={() => {}} onFlyTo={onFlyTo} />);
        fireEvent.click(screen.getAllByText('Fly there')[3]);
        expect(closeTopDialog).toHaveBeenCalled();
        expect(onFlyTo).toHaveBeenCalledWith('pyrox');
    });
});
