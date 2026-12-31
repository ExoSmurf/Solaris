/** @vitest-environment jsdom */
import { StrictMode } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hasOpenDialog, openDialogWithHistory, subscribeToDialogs } from '../../src/ui/dialog/dialogHistory.ts';
import { currentAddress, isKitchenLink, markKitchen, placeOf, readAddress } from '../../src/ui/navigation/address.ts';
import { useAddress } from '../../src/ui/navigation/useAddress.ts';
import { fakeScene } from './fakeScene.ts';

vi.mock('../../src/ui/dialog/dialogHistory.ts', () => ({
    openDialogWithHistory: vi.fn(),
    hasOpenDialog: vi.fn(() => false),
    subscribeToDialogs: vi.fn(() => () => {}),
}));

function Page({ scene, isStarted }: { scene: ReturnType<typeof fakeScene>['scene']; isStarted: boolean }) {
    const visit = useAddress(scene, isStarted);
    return <><button onClick={() => visit('earth')}>Fly there</button><button>Other</button></>;
}

/** Tells the page that a dialog was opened or closed, or that the user went through the history. */
function moveInHistory(isDialogOpen = false) {
    vi.mocked(hasOpenDialog).mockReturnValue(isDialogOpen);
    act(() => vi.mocked(subscribeToDialogs).mock.lastCall![0]());
}

function open(address: string, isStarted = true) {
    history.replaceState({ dialogDepth: 0 }, '', `/${address}`);
    const fake = fakeScene();
    const page = (started: boolean) => <StrictMode><Page scene={fake.scene} isStarted={started} /></StrictMode>;
    const { rerender } = render(page(isStarted));
    return {
        ...fake,
        start: () => rerender(page(true)),
        change: (patch: Parameters<typeof fake.update>[0]) => act(() => fake.update(patch)),
        type: (next: string) => {
            history.replaceState(null, '', `/${next}`);
            window.dispatchEvent(new HashChangeEvent('hashchange'));
        },
    };
}

beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(hasOpenDialog).mockReturnValue(false);
});
afterEach(cleanup);

describe('readAddress', () => {
    it.each([
        ['earth', { place: 'earth' }], ['Neptune', { place: 'neptune' }], ['', { place: '' }], ['reviews', { place: 'reviews' }],
        ['gallery', { dialogId: 'galleryDialog' }], ['commission', { dialogId: 'commissionDialog' }],
        ['moon', {}], ['nowhere', {}],
    ])('%s', (address, expected) => {
        expect(readAddress(address)).toEqual(expected);
    });
});

describe('currentAddress', () => {
    it.each([['/', ''], ['/earth', 'earth'], ['/earth/', 'earth'], ['/#earth', 'earth'], ['/earth?test#venus', 'venus']])('%s', (address, name) => {
        history.replaceState(null, '', address);
        expect(currentAddress()).toBe(name);
    });
});

describe('link to the kitchen', () => {
    it.each([['/commission?kitchen', true], ['/commission?test&kitchen=true', true], ['/commission?kitchen=false', false], ['/commission', false], ['/earth?kitchen', false]])('%s: %s', (address, isLink) => {
        history.replaceState(null, '', address);
        expect(isKitchenLink()).toBe(isLink);
    });

    it('is added to the address and taken away without touching the rest', () => {
        history.replaceState(null, '', '/commission?test');
        markKitchen(true);
        markKitchen(true);
        expect(location.pathname + location.search).toBe('/commission?test&kitchen');
        markKitchen(false);
        expect(location.pathname + location.search).toBe('/commission?test');
    });
});

describe('placeOf', () => {
    it('is empty in the first system, and has a name everywhere else', () => {
        const { getSnapshot } = fakeScene().scene;
        expect(placeOf(getSnapshot())).toBe('');
        expect(placeOf({ ...getSnapshot(), solarNo: 2, bodyId: 'blackhole' })).toBe('blackhole');
        expect(placeOf({ ...getSnapshot(), targetIndex: 2, bodyId: 'earth' })).toBe('earth');
        expect(placeOf({ ...getSnapshot(), targetIndex: 3, bodyId: 'moon' })).toBe('earth');
        expect(placeOf({ ...getSnapshot(), mode: 'stars' })).toBe('reviews');
    });
});

describe('useAddress', () => {
    it('follows the camera without new entries in the history', () => {
        const { change } = open('');
        const entries = history.length;
        change({ targetIndex: 2, bodyId: 'earth', mode: 'travel', isBusy: true });
        expect(location.pathname).toBe('/earth');
        change({ targetIndex: 0, bodyId: 'sun', mode: 'overview', isBusy: false });
        expect(location.pathname + location.hash).toBe('/');
        expect(history.length).toBe(entries);
    });

    it('a linked planet waits for the start and for the end of the intro', () => {
        const { flyTo, start, change } = open('pyrox', false);
        change({ mode: 'intro', isBusy: true });
        start();
        expect(flyTo).not.toHaveBeenCalled();
        expect(location.pathname).toBe('/pyrox');
        change({ mode: 'overview', isBusy: false });
        expect(flyTo.mock.calls).toEqual([['pyrox']]);
    });

    it.each(['gallery', '#gallery'])('a linked dialog opens at once, over the address of the place: %s', (address) => {
        open(address, false);
        expect(openDialogWithHistory).toHaveBeenCalledWith('galleryDialog');
        expect(location.pathname + location.hash).toBe('/');
    });

    it('an address typed later moves the camera, and an unknown one is put right', () => {
        const { flyTo, showStars, type } = open('');
        type('#venus');
        expect(flyTo).toHaveBeenCalledWith('venus');
        type('#reviews');
        expect(showStars).toHaveBeenCalled();
        type('#nowhere');
        expect(location.pathname + location.hash).toBe('/');
    });

    it('an address typed during a flight waits for its end', () => {
        const { flyTo, change, type } = open('');
        change({ isBusy: true, mode: 'travel' });
        type('#venus');
        expect(flyTo).not.toHaveBeenCalled();
        change({ isBusy: false, mode: 'follow' });
        expect(flyTo).toHaveBeenCalledWith('venus');
    });

    it('a planet chosen while the camera is busy waits for its turn', () => {
        const { flyTo, change } = open('');
        change({ isBusy: true, isAway: true });
        fireEvent.click(screen.getByText('Fly there'));
        expect(flyTo).not.toHaveBeenCalled();
        change({ isBusy: false, isAway: false });
        expect(flyTo.mock.calls).toEqual([['earth']]);
    });

    it.each([
        ['another button', () => fireEvent.click(screen.getByText('Other'))],
        ['an arrow', () => fireEvent.keyDown(document.body, { key: 'ArrowRight' })],
        ['Escape', () => fireEvent.keyDown(document.body, { key: 'Escape' })],
        ['a link to a dialog', () => {
            history.replaceState(null, '', '/#commission');
            window.dispatchEvent(new HashChangeEvent('hashchange'));
        }],
    ])('the waiting planet is forgotten after %s', (_, choose) => {
        const { flyTo, change } = open('');
        change({ isBusy: true });
        fireEvent.click(screen.getByText('Fly there'));
        choose();
        change({ isBusy: false });
        expect(flyTo).not.toHaveBeenCalled();
    });

    it('an older link with # gets the new address', () => {
        const { flyTo, change } = open('?test#earth');
        expect(flyTo).toHaveBeenCalledWith('earth');
        change({ targetIndex: 2, bodyId: 'earth', mode: 'travel', isBusy: true });
        expect(location.pathname + location.search + location.hash).toBe('/earth?test');
    });

    it('coming back from a dialog keeps the camera where it is', () => {
        const { flyTo, showOverview, change } = open('');
        change({ targetIndex: 2, bodyId: 'earth', mode: 'follow' });
        moveInHistory(true);
        history.replaceState({ dialogDepth: 0 }, '', '/venus');
        moveInHistory();
        expect(flyTo).not.toHaveBeenCalled();
        expect(showOverview).not.toHaveBeenCalled();
        expect(location.pathname).toBe('/earth');
    });

    it('Back and Forward lead to places and dialogs', () => {
        const { flyTo } = open('');
        history.replaceState({ dialogDepth: 0 }, '', '/venus');
        moveInHistory();
        expect(flyTo).toHaveBeenCalledWith('venus');
        history.replaceState({ dialogDepth: 1 }, '', '/gallery');
        moveInHistory();
        expect(openDialogWithHistory).toHaveBeenCalledWith('galleryDialog');
    });
});
