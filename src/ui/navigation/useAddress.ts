import { useCallback, useEffect, useRef } from 'react';
import { useSolar } from '../../hooks/useSolar.ts';
import type { SolarScene } from '../../scene/createSolarScene.ts';
import { hasOpenDialog, openDialogWithHistory, subscribeToDialogs } from '../dialog/dialogHistory.ts';
import { addressOf, currentAddress, hostOf, placeOf, readAddress } from './address.ts';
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

/**
 * Writes the place to the address without a new entry in the history. An open dialog keeps its own address.
 */
function writePlace(place: string) {
    if (hasOpenDialog() || location.pathname + location.search + location.hash === addressOf(place)) return;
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
    if (place === '') scene.showOverview();
    else if (place === 'reviews') scene.showStars();
    else scene.flyTo(place);
    return render === undefined;
}

/**
 * Keeps the address in step with the page: `/earth`, `/reviews`, `/gallery`, `/commission`. Older links with `#` work too.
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
        if (!isStarted || snapshot.isWarping) return;
        if (wanted.current) head(wanted.current);
        if (wanted.current) return;
        const now = scene.getSnapshot();
        if (!now.isWarping) writePlace(placeOf(now));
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
            writePlace(placeOf(scene.getSnapshot()));
            openDialogWithHistory(dialogId);
        }

        function followTarget() {
            const { place, render } = readAddress(currentAddress());
            const shown = placeOf(scene.getSnapshot());
            if (!isStarted) wanted.current = linkedTarget();
            else if (place === undefined || (place === shown && render === undefined)) writePlace(shown);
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
            isDialogOpen = hasOpenDialog();
            if (isDialogOpen) return;
            if (wasDialogOpen) {
                if (isStarted) writePlace(placeOf(scene.getSnapshot()));
                return;
            }
            if (location.hash) return;
            const { dialogId } = readAddress(currentAddress());
            if (dialogId) openDialogWithHistory(dialogId);
            else followTarget();
        }

        const stopFollowing = subscribeToDialogs(followHistory);
        const { dialogId } = readAddress(currentAddress());
        if (dialogId && !isDialogOpen) openLinkedDialog(dialogId);
        window.addEventListener('hashchange', followTypedAddress);
        return () => {
            stopFollowing();
            window.removeEventListener('hashchange', followTypedAddress);
        };
    }, [scene, isStarted, head]);

    return visit;
}
