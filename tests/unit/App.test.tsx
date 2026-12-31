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
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
    Element.prototype.animate = vi.fn<Element['animate']>();
    vi.stubGlobal('requestAnimationFrame', () => 1);
    vi.stubGlobal('cancelAnimationFrame', () => {});
});

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

describe('App', () => {
    it('asks NASA for the photos from the ISS once, when everything has loaded', () => {
        renderApp();
        expect(fetch).toHaveBeenCalledTimes(1);
        expect(vi.mocked(fetch).mock.calls[0][0]).toMatch(/^https:\/\/images-api\.nasa\.gov\/search/);
    });

    it('has every part exactly once', () => {
        const { container } = renderApp();
        const ids = ['galleryDialog', 'galleryViewer', 'commissionDialog', 'eggToast'];
        for (const id of ids) expect(container.querySelectorAll(`[id="${id}"]`), id).toHaveLength(1);
    });

    it('Start flies into the system', () => {
        const { find, enter } = renderApp();
        expect(find('#entryScreen').className).toBe('');
        fireEvent.click(find('#entryStart'));
        expect(enter).toHaveBeenCalledTimes(1);
        expect(find('#entryScreen').className).toBe('leaving');
    });

    it('shows the planet panel only when the camera is close', () => {
        const { container, change } = renderApp();
        const panel = () => container.querySelector('section[aria-label="Venus"] ol');
        for (const [mode, isShown] of [['focusZoom', false], ['focused', true], ['focusOut', false]] as const) {
            change({ mode });
            expect(Boolean(panel()), mode).toBe(isShown);
        }
    });

    it('shows the error screen when a planet does not load', () => {
        const { container, find, change } = renderApp();
        expect(container.querySelector('#errorScreen')).toBeNull();
        change({ hasError: true });
        expect(find('#errorScreen').textContent).toContain('did not load');
    });
});
