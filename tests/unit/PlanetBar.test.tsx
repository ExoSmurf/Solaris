/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { PlanetBar } from '../../src/ui/planetBar/PlanetBar.tsx';
import { fakeScene } from './fakeScene.ts';

afterEach(cleanup);

describe('PlanetBar', () => {
    it('shows nothing until the scene is loaded', () => {
        const { scene, update } = fakeScene({ isLoaded: false });
        render(<PlanetBar scene={scene} />);
        expect(screen.queryAllByRole('button')).toHaveLength(0);
        act(() => update({ isLoaded: true }));
        expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(['Sun', 'Venus', 'Earth', 'Saturn', 'Pluto']);
    });

    it('selects by scene index, counting the hidden moon', () => {
        const { scene, select } = fakeScene();
        render(<PlanetBar scene={scene} />);
        fireEvent.click(screen.getByRole('button', { name: 'Saturn' }));
        expect(select).toHaveBeenCalledWith(4, { fast: true });
    });

    it('marks the active planet and the busy state', () => {
        const { scene, update } = fakeScene({ targetIndex: 2 });
        render(<PlanetBar scene={scene} />);
        const earth = screen.getByRole('button', { name: 'Earth' });
        expect(earth.className).toBe('planetBar-btn active');
        act(() => update({ isBusy: true }));
        expect(earth.className).toBe('planetBar-btn active disabled');
    });

    it('switches to the planets of the other system', () => {
        const { scene, update } = fakeScene();
        render(<PlanetBar scene={scene} />);
        act(() => update({ solarNo: 2, targetIndex: 0 }));
        expect(screen.getAllByRole('button')).toHaveLength(6);
    });
});
