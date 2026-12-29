/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DepthScale } from '../../src/ui/navigation/DepthScale.tsx';
import { Dock } from '../../src/ui/navigation/Dock.tsx';
import { Footer } from '../../src/ui/navigation/Footer.tsx';
import { PlanetTag } from '../../src/ui/navigation/PlanetTag.tsx';
import { useNavigationKeys } from '../../src/ui/navigation/useNavigationKeys.ts';
import { fakeScene } from './fakeScene.ts';

const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });
const earth = { targetIndex: 2, bodyId: 'earth' };

afterEach(cleanup);

describe('DepthScale', () => {
    it('marks how deep the camera is', () => {
        const { scene, update } = fakeScene();
        const { container } = render(<DepthScale scene={scene} />);
        const current = () => container.querySelector('[aria-current]')!.textContent;
        expect(current()).toBe('System4 worlds');
        act(() => update({ ...earth, mode: 'follow' }));
        expect(current()).toBe('PlanetEarth');
        for (const mode of ['focusLock', 'focusHold', 'focusZoom', 'focused'] as const) {
            act(() => update({ mode }));
            expect(current()).toBe('Renders8 renders');
        }
        act(() => update({ mode: 'focusOut' }));
        expect(current()).toBe('PlanetEarth');
    });

    it('goes up and down with its buttons', () => {
        const { scene, update, next, setFocus, showOverview } = fakeScene();
        render(<DepthScale scene={scene} />);
        expect(button(/Renders/).disabled).toBe(true);
        fireEvent.click(button(/Planet/));
        expect(next).toHaveBeenCalledTimes(1);
        act(() => update({ ...earth, mode: 'follow' }));
        fireEvent.click(button(/Renders/));
        expect(setFocus).toHaveBeenLastCalledWith(true);
        act(() => update({ mode: 'focused' }));
        fireEvent.click(button(/Planet/));
        expect(setFocus).toHaveBeenLastCalledWith(false);
        fireEvent.click(button(/System/));
        expect(showOverview).toHaveBeenCalledTimes(1);
    });
});

describe('Dock', () => {
    it('shows the worlds without moons and selects by scene index', () => {
        const { scene, select, nextSolar } = fakeScene();
        render(<Dock scene={scene} />);
        const names = screen.getAllByRole('button').map((item) => item.getAttribute('aria-label') ?? item.textContent);
        expect(names).toEqual(['Sun, whole system', 'Venus, 5 renders', 'Earth, 8 renders', 'Saturn, no renders yet', 'Pluto, 1 render', 'Black holesystem']);
        fireEvent.click(button(/Saturn/));
        expect(select).toHaveBeenCalledWith(4, { fast: true });
        fireEvent.click(button(/Black hole/));
        expect(nextSolar).toHaveBeenCalledTimes(1);
    });

    it('marks the current world, the busy state and hides between the systems', () => {
        const { scene, update } = fakeScene(earth);
        render(<Dock scene={scene} />);
        expect(button(/Earth/).getAttribute('aria-current')).toBe('true');
        act(() => update({ isBusy: true, isBetweenSystems: true }));
        expect(button(/Earth/).getAttribute('aria-disabled')).toBe('true');
        expect(screen.getByRole('navigation').dataset.stowed).toBe('true');
        act(() => update({ solarNo: 2, targetIndex: 0 }));
        expect(screen.getAllByRole('button')).toHaveLength(7);
    });
});

describe('PlanetTag', () => {
    it('invites closer only when the camera follows a planet', () => {
        const { scene, update, setFocus } = fakeScene({ ...earth, mode: 'travel' });
        render(<PlanetTag scene={scene} />);
        expect(screen.queryByRole('button')).toBeNull();
        act(() => update({ mode: 'follow' }));
        fireEvent.click(button('View renders'));
        expect(setFocus).toHaveBeenCalledWith(true);
        act(() => update({ bodyId: 'saturn' }));
        expect(button('Take a closer look')).toBeTruthy();
    });
});

describe('Footer', () => {
    it('switches the graphics quality', () => {
        const { scene, update, setLowQuality } = fakeScene();
        render(<Footer scene={scene} />);
        fireEvent.click(button('Graphics: high'));
        expect(setLowQuality).toHaveBeenLastCalledWith(true);
        act(() => update({ lowQuality: true }));
        fireEvent.click(button('Graphics: low'));
        expect(setLowQuality).toHaveBeenLastCalledWith(false);
    });
});

describe('useNavigationKeys', () => {
    function Keys({ scene, isStarted = true }: { scene: ReturnType<typeof fakeScene>['scene']; isStarted?: boolean }) {
        useNavigationKeys(scene, isStarted);
        return <button>Other</button>;
    }
    const press = (key: string, target: Element = document.body) => fireEvent.keyDown(target, { key });

    it('flies between worlds and levels', () => {
        const { scene, update, next, previous, setFocus, showOverview } = fakeScene({ ...earth, mode: 'follow' });
        render(<Keys scene={scene} />);
        press('ArrowRight');
        press('ArrowLeft');
        expect([next.mock.calls.length, previous.mock.calls.length]).toEqual([1, 1]);
        press('Enter');
        expect(setFocus).toHaveBeenLastCalledWith(true);
        update({ mode: 'focused' });
        press('Escape');
        expect(setFocus).toHaveBeenLastCalledWith(false);
        update({ mode: 'follow' });
        press('Escape');
        expect(showOverview).toHaveBeenCalledTimes(1);
    });

    it('stays quiet before the start, on a focused button and under a dialog', () => {
        const { scene, next, setFocus } = fakeScene({ ...earth, mode: 'follow' });
        const { rerender } = render(<Keys scene={scene} isStarted={false} />);
        press('ArrowRight');
        rerender(<Keys scene={scene} />);
        press('Enter', button('Other'));
        const dialog = document.body.appendChild(document.createElement('dialog'));
        dialog.setAttribute('open', '');
        press('ArrowRight');
        dialog.remove();
        expect(next).not.toHaveBeenCalled();
        expect(setFocus).not.toHaveBeenCalled();
        vi.restoreAllMocks();
    });
});
