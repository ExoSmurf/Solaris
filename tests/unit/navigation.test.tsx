/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DepthScale } from '../../src/ui/navigation/DepthScale.tsx';
import { Dock } from '../../src/ui/navigation/Dock.tsx';
import { Footer } from '../../src/ui/navigation/Footer.tsx';
import { keyHints } from '../../src/ui/navigation/levels.ts';
import { PlanetTag } from '../../src/ui/navigation/PlanetTag.tsx';
import { useNavigationKeys } from '../../src/ui/navigation/useNavigationKeys.ts';
import { SkyDock } from '../../src/ui/reviews/SkyDock.tsx';
import { ReviewSky } from '../../src/ui/reviews/ReviewSky.tsx';
import { reviewGroups } from '../../src/config/reviews.ts';
import type { SolarSnapshot } from '../../src/scene/createSolarScene.ts';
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

describe('Stars level', () => {
    it('is marked during the flight and at the sky, and other levels lead back', () => {
        const { scene, update, showStars, showOverview, next } = fakeScene();
        const { container } = render(<DepthScale scene={scene} />);
        fireEvent.click(button(/Stars/));
        expect(showStars).toHaveBeenCalledTimes(1);
        for (const mode of ['toStars', 'stars'] as const) {
            act(() => update({ mode }));
            expect(container.querySelector('[aria-current]')!.textContent).toBe('StarsReviews');
        }
        expect(button(/Renders/).disabled).toBe(true);
        fireEvent.click(button(/System/));
        fireEvent.click(button(/Planet/));
        expect([showOverview.mock.calls.length, next.mock.calls.length]).toEqual([1, 1]);
    });

    it('hides the dock and changes the key hints', () => {
        const { scene } = fakeScene({ mode: 'stars' });
        const { container } = render(<><Dock scene={scene} /><Footer scene={scene} /></>);
        expect(container.querySelector('nav')!.dataset.stowed).toBe('true');
        expect(container.querySelector('nav')!.hasAttribute('inert')).toBe(true);
        expect(screen.getByText(/next review/)).toBeTruthy();
    });

    it('shows one star for each review of the group and walks them with buttons and arrows', () => {
        const { scene, update, showReview } = fakeScene({ mode: 'toStars' });
        const { reviews } = reviewGroups[0];
        render(<ReviewSky scene={scene} />);
        expect(screen.queryByRole('region')).toBeNull();
        act(() => update({ mode: 'stars' }));
        expect(screen.getAllByRole('button', { name: /^Review by/ })).toHaveLength(reviews.length);
        const quote = () => document.querySelector('blockquote')!.textContent;
        expect(quote()).toBe(reviews[0].quote);
        fireEvent.click(button('Next'));
        expect(quote()).toBe(reviews[1].quote);
        fireEvent.keyDown(document.body, { key: 'ArrowRight' });
        expect(quote()).toBe(reviews[2].quote);
        expect(showReview).toHaveBeenLastCalledWith(2);
        fireEvent.keyDown(document.body, { key: 'ArrowLeft' });
        fireEvent.click(button('Previous'));
        expect(quote()).toBe(reviews[0].quote);
        const star = button(`Review by ${reviews[3].author}`);
        star.focus();
        fireEvent.click(star);
        fireEvent.keyDown(star, { key: 'ArrowRight' });
        expect(document.activeElement).toBe(button(`Review by ${reviews[4].author}`));
    });

    it('flies to the next constellation after the last review and back to the last one', () => {
        const { scene, update, showStars } = fakeScene({ mode: 'stars' });
        render(<ReviewSky scene={scene} />);
        const quote = () => document.querySelector('blockquote')!.textContent;
        fireEvent.click(button('Previous'));
        expect(showStars).toHaveBeenLastCalledWith(2);
        act(() => update({ skyIndex: 2 }));
        expect(quote()).toBe(reviewGroups[2].reviews.at(-1)!.quote);
        fireEvent.click(button('Next'));
        expect(showStars).toHaveBeenLastCalledWith(0);
        act(() => update({ skyIndex: 0 }));
        expect(quote()).toBe(reviewGroups[0].reviews[0].quote);
    });
});

describe('SkyDock', () => {
    it('shows the topics only at the stars and flies to the chosen one', () => {
        const { scene, update, showStars } = fakeScene({ mode: 'overview' });
        render(<SkyDock scene={scene} />);
        const dock = screen.getByRole('navigation', { name: 'Review topics', hidden: true });
        expect(dock.hasAttribute('inert')).toBe(true);
        act(() => update({ mode: 'toStars' }));
        expect(dock.hasAttribute('inert')).toBe(true);
        act(() => update({ mode: 'stars' }));
        expect(dock.hasAttribute('inert')).toBe(false);
        expect(button('The result, 7 reviews').getAttribute('aria-current')).toBe('true');
        fireEvent.click(button('Speed, 6 reviews'));
        expect(showStars).toHaveBeenLastCalledWith(1);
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

    it('leaves the arrows to the reviews at the stars, Escape goes back to the system', () => {
        const { scene, next, previous, showOverview } = fakeScene({ mode: 'stars' });
        render(<Keys scene={scene} />);
        press('ArrowRight');
        press('ArrowLeft');
        press('Enter');
        expect(next.mock.calls.length + previous.mock.calls.length).toBe(0);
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

describe('shortcuts of the browser', () => {
    it.each(['altKey', 'ctrlKey', 'metaKey'])('%s with an arrow or Enter does nothing', (modifier) => {
        const { scene, next, previous, setFocus, showStars } = fakeScene({ ...earth, mode: 'follow' });
        function Keys() {
            useNavigationKeys(scene, true);
            return null;
        }
        render(<Keys />);
        for (const key of ['ArrowLeft', 'ArrowRight', 'Enter']) fireEvent.keyDown(document.body, { key, [modifier]: true });
        cleanup();
        const stars = fakeScene({ mode: 'stars' });
        render(<ReviewSky scene={stars.scene} />);
        const review = document.querySelector('blockquote')!.textContent;
        fireEvent.keyDown(document.body, { key: 'ArrowRight', [modifier]: true });
        expect(document.querySelector('blockquote')!.textContent).toBe(review);
        for (const command of [next, previous, setFocus, showStars]) expect(command).not.toHaveBeenCalled();
    });
});

describe('focus after a click', () => {
    it('leaves a button clicked with the mouse, and stays on a button pressed from the keyboard', () => {
        const { scene } = fakeScene({ ...earth, mode: 'follow' });
        render(<><Dock scene={scene} /><DepthScale scene={scene} /><Footer scene={scene} /></>);
        for (const name of [/^Venus/, /^Renders/, /^Graphics/]) {
            button(name).focus();
            fireEvent.click(button(name), { detail: 0 });
            expect(document.activeElement).toBe(button(name));
            fireEvent.click(button(name), { detail: 1 });
            expect(document.activeElement).toBe(document.body);
        }
    });
});

describe('keyHints', () => {
    const hintsFor = (mode: SolarSnapshot['mode'], targetIndex: number, bodyId: string) =>
        keyHints({ mode, targetIndex, bodyId, isAway: false, isVisitorShown: false }).map(({ keys, action }) => `${keys.join(' ')} ${action}`);

    it('names only the keys that work at each level', () => {
        expect(hintsFor('overview', 0, 'sun')).toEqual(['Left Right next world']);
        expect(hintsFor('stars', 0, 'sun')).toEqual(['Left Right next review', 'Esc back']);
        expect(hintsFor('follow', 2, 'earth')).toEqual(['Left Right next world', 'Enter view renders', 'Esc back']);
        expect(hintsFor('follow', 4, 'saturn')).toEqual(['Left Right next world', 'Enter closer look', 'Esc back']);
        expect(hintsFor('focused', 2, 'earth')).toEqual(['Up Down next render', 'Enter full size', 'Left Right next world', 'Esc back']);
        expect(hintsFor('focused', 4, 'saturn')).toEqual(['Left Right next world', 'Esc back']);
    });
});
