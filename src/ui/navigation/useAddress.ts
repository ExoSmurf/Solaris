import { useCallback, useEffect, useRef } from 'react';
import { useSolar } from '../../hooks/useSolar.ts';
import type { SolarScene, SolarSnapshot } from '../../scene/createSolarScene.ts';
import { hasOpenDialog, openDialogWithHistory, subscribeToDialogs } from '../dialog/dialogHistory.ts';
import { addressOf, currentAddress, homeOf, hostOf, placeOf, readAddress } from './address.ts';
import { isShortcut } from './keyboard.ts';

/** A place to show, and the index of its render when the link leads to one. */
interface Target {
    place: string;
    render?: number;
}

const CHOICE_KEYS = ['ArrowLeft', 'ArrowRight', 'Enter', 'Escape'];

/**
 * What the address of the page leads to. The first system needs no flight.
 */
function linkedTarget(): Target | null {
    const { place, render } = readAddress(currentAddress());
    return place ? { place, render } : null;
}

/** Whether the current entry of the history stands over the one of the whole system. */
const isAway = () => Boolean(history.state?.isAway);

/** Whether the current entry of the history is the one of the whole system. */
const isHome = () => !isAway() && !history.state?.dialogDepth;

/** True from the moment when the page itself goes back in the history until the browser does it. */
let isReturning = false;

/** Puts an entry with this address over the one of the whole system. */
function addEntry(home: string, address: string) {
    history.replaceState(history.state, '', addressOf(home));
    history.pushState({ dialogDepth: 0, isAway: true }, '', address);
}

/**
 * Writes the place of the camera to the address. Everything away from the whole system has one entry over it in the history,
 * so Back leads to the system, and the next planets only change that entry. An open dialog keeps its own address.
 */
function writePlace(now: SolarSnapshot) {
    if (hasOpenDialog() || isReturning) return;
    const place = placeOf(now);
    const home = homeOf(now);
    if (place === home && isAway()) {
        isReturning = true;
        history.back();
        return;
    }
    if (place !== home && !isAway()) {
        addEntry(home, addressOf(place));
        return;
    }
    if (location.pathname + location.search + location.hash === addressOf(place)) return;
    history.replaceState(history.state, '', addressOf(place));
}

/**
 * Takes the camera to the target, or one step closer: a render needs a flight to its planet and then the close view,
 * where the panel of the planet opens it. A visitor of a planet is shown in the same way.
 * @returns whether nothing more is left to do
 */
function goTo(scene: SolarScene, { place, render }: Target) {
    const host = hostOf(place);
    scene.showVisitor(false);
    const now = scene.getSnapshot();
    if (host || (render !== undefined && placeOf(now) === place)) {
        if (host && now.bodyId !== host.id) scene.flyTo(host.id);
        else if (now.mode !== 'focused') scene.setFocus(true);
        else {
            if (host) scene.showVisitor(true);
            return true;
        }
        return false;
    }
    if (place === '' || place === homeOf(now)) scene.showOverview();
    else if (place === 'reviews') scene.showStars();
    else scene.flyTo(place);
    return render === undefined;
}

/**
 * Keeps the address in step with the page: `/earth`, `/reviews`, `/gallery`, `/commission`. Older links with `#` work too.
 * Back from a planet or from the reviews leads to the whole system.
 * A link opens its dialog at once, and its planet or render after the start. Works without reloading the page.
 * @returns function that takes the camera to a place, also when the camera is busy now: then the place waits for its turn,
 * until the user chooses something else
 */
export function useAddress(scene: SolarScene, isStarted: boolean) {
    const snapshot = useSolar(scene);
    const wanted = useRef<Target | null>(linkedTarget());

    const head = useCallback((target: Target) => {
        wanted.current = target;
        if (!scene.getSnapshot().isBusy && goTo(scene, target)) wanted.current = null;
    }, [scene]);
    const visit = useCallback((place: string) => head({ place }), [head]);

    useEffect(() => {
        const target = wanted.current;
        const home = homeOf(scene.getSnapshot());
        if (isStarted && target && target.place !== home && !isAway() && !hasOpenDialog()) addEntry(home, location.href);
    }, [scene, isStarted]);

    useEffect(() => {
        if (!isStarted || snapshot.isWarping) return;
        if (wanted.current) head(wanted.current);
        if (wanted.current) return;
        const now = scene.getSnapshot();
        if (!now.isWarping) writePlace(now);
    }, [scene, snapshot, isStarted, head]);

    useEffect(() => {
        if (!isStarted) return;

        function handleClick({ target }: MouseEvent) {
            if ((target as Element).closest('button')) wanted.current = null;
        }

        function handleKey(event: KeyboardEvent) {
            if (!event.repeat && !isShortcut(event) && CHOICE_KEYS.includes(event.key)) wanted.current = null;
        }

        window.addEventListener('click', handleClick, true);
        window.addEventListener('keydown', handleKey, true);
        return () => {
            window.removeEventListener('click', handleClick, true);
            window.removeEventListener('keydown', handleKey, true);
        };
    }, [isStarted]);

    useEffect(() => {
        let isDialogOpen = hasOpenDialog();

        function openLinkedDialog(dialogId: string) {
            history.replaceState({ dialogDepth: 0 }, '', addressOf(''));
            writePlace(scene.getSnapshot());
            openDialogWithHistory(dialogId);
        }

        function followTarget() {
            const { place, render } = readAddress(currentAddress());
            const now = scene.getSnapshot();
            if (!isStarted) wanted.current = linkedTarget();
            else if (place === undefined || (place === placeOf(now) && render === undefined)) writePlace(now);
            else head({ place, render });
        }

        function followTypedAddress() {
            if (!location.hash) return;
            const { dialogId } = readAddress(currentAddress());
            if (!dialogId) {
                followTarget();
                return;
            }
            wanted.current = null;
            if (!hasOpenDialog()) openLinkedDialog(dialogId);
        }

        function followHistory() {
            const wasDialogOpen = isDialogOpen;
            const wasReturning = isReturning;
            isDialogOpen = hasOpenDialog();
            isReturning = false;
            if (isDialogOpen) return;
            if (wasDialogOpen || wasReturning) {
                if (isStarted) writePlace(scene.getSnapshot());
                return;
            }
            if (location.hash) return;
            const { dialogId } = readAddress(currentAddress());
            const now = scene.getSnapshot();
            if (dialogId) openDialogWithHistory(dialogId);
            else if (isStarted && isHome() && placeOf(now) !== homeOf(now)) head({ place: homeOf(now) });
            else followTarget();
        }

        const stopFollowing = subscribeToDialogs(followHistory);
        const { dialogId } = readAddress(currentAddress());
        if (dialogId && !isDialogOpen) openLinkedDialog(dialogId);
        window.addEventListener('hashchange', followTypedAddress);
        return () => {
            stopFollowing();
            isReturning = false;
            window.removeEventListener('hashchange', followTypedAddress);
        };
    }, [scene, isStarted, head]);

    return visit;
}
