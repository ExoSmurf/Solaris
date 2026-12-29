/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { bodyInfo } from '../../src/config/info.ts';
import { closeTopDialog, openDialogWithHistory } from '../../src/ui/dialog/dialogHistory.ts';
import { PlanetPhotos } from '../../src/ui/info/PlanetPhotos.tsx';
import { fakeScene } from './fakeScene.ts';

vi.mock('../../src/ui/dialog/dialogHistory.ts', () => ({
    openDialogWithHistory: vi.fn(),
    closeTopDialog: vi.fn(),
    syncClosedDialog: vi.fn(),
}));

const VENUS = bodyInfo.venus.images!;

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

function renderPhotos(bodyId: string | null = 'venus') {
    const { scene, update } = fakeScene({ bodyId });
    const { container } = render(<PlanetPhotos scene={scene} onCommission={() => {}} />);
    const click = (selector: string) => fireEvent.click(container.querySelector(selector)!);
    const slides = () => [...container.querySelectorAll('.slides')];
    const shown = () => slides().findIndex((slide) => slide.classList.contains('wyswietlanie'));
    const dialogImage = () => container.querySelector('#dialogImg')!.getAttribute('src');
    return { container, click, slides, shown, dialogImage, visit: (id: string) => act(() => update({ bodyId: id })) };
}

describe('PlanetPhotos', () => {
    it('shows one slide at a time and wraps around with the arrows', () => {
        const { click, slides, shown } = renderPhotos();
        expect(slides()).toHaveLength(VENUS.length);
        expect(shown()).toBe(0);
        click('#svgRight');
        expect(shown()).toBe(1);
        click('#svgLeft');
        click('#svgLeft');
        expect(shown()).toBe(VENUS.length - 1);
        click('#svgRight2');
        expect(shown()).toBe(0);
    });

    it('opens the clicked photo and changes it with a thumbnail', () => {
        const { click, shown, dialogImage } = renderPhotos();
        click('.slides');
        expect(openDialogWithHistory).toHaveBeenCalledWith('dialogee');
        expect(dialogImage()).toContain(`${VENUS[0]}.webp`);
        click('.column:nth-of-type(4) img');
        expect(dialogImage()).toContain(`${VENUS[2]}.webp`);
        expect(shown()).toBe(2);
    });

    it('keeps the slide after closing the dialog', () => {
        const { container, click, shown, dialogImage } = renderPhotos();
        click('.slides');
        click('#svgRight2');
        click('#svgClose');
        expect(closeTopDialog).toHaveBeenCalledTimes(1);
        fireEvent(container.querySelector('#dialogee')!, new Event('close'));
        expect(dialogImage()).toBeNull();
        expect(shown()).toBe(1);
    });

    it('starts from the first photo on another planet', () => {
        const { click, slides, shown, visit } = renderPhotos();
        click('#svgRight');
        visit('earth');
        expect(slides()).toHaveLength(bodyInfo.earth.images!.length);
        expect(shown()).toBe(0);
    });

    it('does not break without photos', () => {
        const { click, slides, visit } = renderPhotos(null);
        click('#svgRight');
        visit('saturn');
        click('#svgLeft');
        expect(slides()).toHaveLength(0);
    });
});
