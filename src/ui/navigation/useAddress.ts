import { useCallback, useEffect, useRef } from 'react';
import { useSolar } from '../../hooks/useSolar.ts';
import type { SolarScene } from '../../scene/createSolarScene.ts';
import { hasOpenDialog, openDialogWithHistory } from '../dialog/dialogHistory.ts';
import { placeOf, readAddress } from './address.ts';
import { isShortcut } from './keyboard.ts';

const CHOICE_KEYS = ['ArrowLeft', 'ArrowRight', 'Enter', 'Escape'];

/**
 * Writes the place to the address without a new entry in the history. An open dialog keeps its own address.
 */
function writePlace(place: string) {
    if (hasOpenDialog() || location.hash === (place && `#${place}`)) return;
    history.replaceState(history.state, '', place ? `#${place}` : location.pathname + location.search);
}

function goTo(scene: SolarScene, place: string) {
    if (place === '') scene.showOverview();
    else if (place === 'reviews') scene.showStars();
    else scene.flyTo(place);
}

/**
 * Keeps the address in step with the page: `#earth`, `#reviews`, `#gallery`, `#commission`.
 * A link opens its dialog at once, and its planet after the start. Works without reloading the page.
 * @returns function that takes the camera to a place, also when the camera is busy now: then the place waits for its turn,
 * until the user chooses something else
 */
export function useAddress(scene: SolarScene, isStarted: boolean) {
    const snapshot = useSolar(scene);
    const wanted = useRef(readAddress(location.hash).place || null);

    const visit = useCallback((place: string) => {
        if (scene.getSnapshot().isBusy) wanted.current = place;
        else goTo(scene, place);
    }, [scene]);

    useEffect(() => {
        if (!isStarted || snapshot.isWarping) return;
        if (wanted.current !== null) {
            if (snapshot.isBusy) return;
            const place = wanted.current;
            wanted.current = null;
            goTo(scene, place);
        }
        const now = scene.getSnapshot();
        if (!now.isWarping) writePlace(placeOf(now));
    }, [scene, snapshot, isStarted]);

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
        function openLinkedDialog(dialogId: string) {
            history.replaceState({ dialogDepth: 0 }, '', location.pathname + location.search);
            writePlace(placeOf(scene.getSnapshot()));
            openDialogWithHistory(dialogId);
        }

        function followAddress({ oldURL }: HashChangeEvent) {
            const { dialogId, place } = readAddress(location.hash);
            const isBackFromDialog = history.state !== null && readAddress(new URL(oldURL).hash).dialogId !== undefined;
            if (dialogId) {
                wanted.current = null;
                if (!hasOpenDialog()) openLinkedDialog(dialogId);
                return;
            }
            if (!isStarted) wanted.current = place || null;
            else if (isBackFromDialog || place === undefined) writePlace(placeOf(scene.getSnapshot()));
            else visit(place);
        }

        const { dialogId } = readAddress(location.hash);
        if (dialogId && !hasOpenDialog()) openLinkedDialog(dialogId);
        window.addEventListener('hashchange', followAddress);
        return () => window.removeEventListener('hashchange', followAddress);
    }, [scene, isStarted, visit]);

    return visit;
}
