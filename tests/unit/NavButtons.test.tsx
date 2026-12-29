/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { NavButtons } from '../../src/ui/controls/NavButtons.tsx';
import { fakeScene } from './fakeScene.ts';

afterEach(cleanup);

describe('NavButtons', () => {
    it('shows three buttons with the ids used by CSS and e2e tests', () => {
        render(<NavButtons scene={fakeScene().scene} />);
        expect(screen.getByRole('button', { name: 'Next' }).id).toBe('next');
        expect(screen.getByRole('button', { name: 'Solar View' }).id).toBe('solar');
        expect(screen.getByRole('button', { name: 'Next Solar System' }).id).toBe('nextSolar');
    });

    it('sends the right command to the scene', () => {
        const { scene, next, showOverview, nextSolar } = fakeScene();
        render(<NavButtons scene={scene} />);
        fireEvent.click(screen.getByRole('button', { name: 'Next' }));
        expect(next).toHaveBeenCalledTimes(1);
        fireEvent.click(screen.getByRole('button', { name: 'Solar View' }));
        expect(showOverview).toHaveBeenCalledTimes(1);
        fireEvent.click(screen.getByRole('button', { name: 'Next Solar System' }));
        expect(nextSolar).toHaveBeenCalledTimes(1);
    });

    it('locks Next and Solar View while the camera is moving', () => {
        const { scene, update } = fakeScene();
        render(<NavButtons scene={scene} />);
        const next = screen.getByRole<HTMLButtonElement>('button', { name: 'Next' });
        const overview = screen.getByRole<HTMLButtonElement>('button', { name: 'Solar View' });
        expect(next.disabled).toBe(false);
        act(() => update({ isBusy: true }));
        expect(next.disabled).toBe(true);
        expect(overview.disabled).toBe(true);
        act(() => update({ isBusy: false }));
        expect(next.disabled).toBe(false);
    });
});
