import { useEffect } from 'react';
import { hasOpenDialog, subscribeToDialogs } from '../dialog/dialogHistory.ts';
import { addressOf, currentAddress, readAddress } from '../navigation/address.ts';

/**
 * Opens the render from the address, like `/earth/tropical-archipelago`, when its planet is on the screen.
 * The address of the planet stays under the viewer, so closing it leads there.
 * @param open - has to be stable, because every new one reads the address again
 */
export function useLinkedRender(bodyId: string, open: (index: number) => void) {
    useEffect(() => {
        function follow() {
            const { place, render } = readAddress(currentAddress());
            if (place !== bodyId || render === undefined || hasOpenDialog()) return;
            history.replaceState(history.state, '', addressOf(place));
            open(render);
        }

        follow();
        const stopFollowing = subscribeToDialogs(follow);
        window.addEventListener('hashchange', follow);
        return () => {
            stopFollowing();
            window.removeEventListener('hashchange', follow);
        };
    }, [bodyId, open]);
}
