/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { LowQualitySwitch } from '../../src/ui/controls/LowQualitySwitch.tsx';
import { PlanetFocusSwitch } from '../../src/ui/controls/PlanetFocusSwitch.tsx';
import { fakeScene } from './fakeScene.ts';

const checkbox = () => screen.getByRole<HTMLInputElement>('checkbox');

afterEach(cleanup);

describe('LowQualitySwitch', () => {
    it('has a visible label connected to the checkbox', () => {
        render(<LowQualitySwitch scene={fakeScene().scene} />);
        expect(screen.getByLabelText(/Low Quality:/)).toBe(checkbox());
    });

    it('keeps the id and shows the state of the scene', () => {
        const { scene, update } = fakeScene();
        render(<LowQualitySwitch scene={scene} />);
        expect(checkbox().id).toBe('switch2');
        expect(checkbox().checked).toBe(false);
        act(() => update({ lowQuality: true }));
        expect(checkbox().checked).toBe(true);
    });

    it('turns low quality on and off', () => {
        const { scene, update, setLowQuality } = fakeScene();
        render(<LowQualitySwitch scene={scene} />);
        fireEvent.click(checkbox());
        expect(setLowQuality).toHaveBeenLastCalledWith(true);
        act(() => update({ lowQuality: true }));
        fireEvent.click(checkbox());
        expect(setLowQuality).toHaveBeenLastCalledWith(false);
    });
});

describe('PlanetFocusSwitch', () => {
    it('has a visible label connected to the checkbox', () => {
        render(<PlanetFocusSwitch scene={fakeScene().scene} />);
        expect(screen.getByLabelText(/Planet Focus:/)).toBe(checkbox());
    });

    it('is locked in the overview and while the camera is moving', () => {
        const { scene, update } = fakeScene({ mode: 'overview' });
        render(<PlanetFocusSwitch scene={scene} />);
        expect(checkbox().id).toBe('switch');
        expect(checkbox().disabled).toBe(true);
        act(() => update({ mode: 'follow' }));
        expect(checkbox().disabled).toBe(false);
        act(() => update({ isBusy: true }));
        expect(checkbox().disabled).toBe(true);
    });

    it.each(['focusLock', 'focusHold', 'focusZoom', 'focused'] as const)('is on in the %s mode', (mode) => {
        render(<PlanetFocusSwitch scene={fakeScene({ mode }).scene} />);
        expect(checkbox().checked).toBe(true);
    });

    it.each(['overview', 'travel', 'follow', 'focusOut'] as const)('is off in the %s mode', (mode) => {
        render(<PlanetFocusSwitch scene={fakeScene({ mode }).scene} />);
        expect(checkbox().checked).toBe(false);
    });

    it('zooms in and out', () => {
        const { scene, update, setFocus } = fakeScene({ mode: 'follow' });
        render(<PlanetFocusSwitch scene={scene} />);
        fireEvent.click(checkbox());
        expect(setFocus).toHaveBeenLastCalledWith(true);
        act(() => update({ mode: 'focused' }));
        fireEvent.click(checkbox());
        expect(setFocus).toHaveBeenLastCalledWith(false);
    });
});
