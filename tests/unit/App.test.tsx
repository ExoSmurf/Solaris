/** @vitest-environment jsdom */
import { StrictMode } from 'react';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../src/ui/App.tsx';
import { fakeScene } from './fakeScene.ts';

function renderApp() {
    const { scene, update, enter } = fakeScene({ bodyId: 'venus', mode: 'follow' });
    const { container } = render(<StrictMode><App scene={scene} /></StrictMode>);
    const find = (selector: string) => container.querySelector<HTMLElement>(selector)!;
    return { container, find, enter, change: (patch: Parameters<typeof update>[0]) => act(() => update(patch)) };
}

beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', () => 1);
    vi.stubGlobal('cancelAnimationFrame', () => {});
});

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

describe('App', () => {
    it('has every part exactly once', () => {
        const { container } = renderApp();
        const ids = ['main', 'next', 'solar', 'nextSolar', 'switch', 'switch2', 'note', 'inspekcja', 'inspekcjaDane', 'navs', 'contact', 'planetBar', 'masterGallery', 'eggToast'];
        for (const id of ids) expect(container.querySelectorAll(`[id="${id}"]`), id).toHaveLength(1);
    });

    it('Start flies into the system and slides the menu in', () => {
        const { find, enter } = renderApp();
        expect(find('#entryScreen').className).toBe('');
        expect(find('#main').className).toBe('');
        fireEvent.click(find('#entryStart'));
        expect(enter).toHaveBeenCalledTimes(1);
        expect(find('#entryScreen').className).toBe('leaving');
        expect(find('#main').className).toBe('slideIn');
    });

    it('shows the info panel only when the camera is focused', () => {
        const { find, change } = renderApp();
        for (const [mode, display] of [['focusZoom', 'none'], ['focused', 'block'], ['focusOut', 'none']] as const) {
            change({ mode });
            expect(find('#inspekcja').style.display).toBe(display);
            expect(find('#inspekcjaDane').style.display).toBe(display);
        }
    });

    it('scrambles the text on focus and restores it when leaving, also with a new planet at once', () => {
        const { container, find, change } = renderApp();
        change({ mode: 'focused' });
        expect(container.querySelectorAll('.scramble-run').length).toBeGreaterThan(5);
        change({ mode: 'focusOut' });
        expect(container.querySelector('.scramble-run')).toBeNull();
        expect(find('#name').textContent).toBe('Venus');
        change({ mode: 'focused' });
        change({ mode: 'follow', bodyId: 'earth' });
        expect(container.querySelector('.scramble-run')).toBeNull();
        expect(find('#name').textContent).toBe('Earth');
        expect(find('#informacjeRess').textContent).toContain('Diamonds');
        expect(find('#informacjeRess').textContent).not.toContain('Lumicite');
    });

    it('shows the error screen when a planet does not load', () => {
        const { container, find, change } = renderApp();
        expect(container.querySelector('#errorScreen')).toBeNull();
        change({ hasError: true });
        expect(find('#errorScreen').textContent).toContain('did not load');
    });

    it('hides the bottom bar between the systems', () => {
        const { find, change } = renderApp();
        expect(find('#navs').className).toBe('');
        change({ isBetweenSystems: true });
        expect(find('#navs').className).toBe('stowed');
    });
});
