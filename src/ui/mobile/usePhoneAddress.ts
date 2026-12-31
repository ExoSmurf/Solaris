import { useEffect } from 'react';
import { hasOpenDialog, openDialogWithHistory } from '../dialog/dialogHistory.ts';
import { currentAddress, hostOf, readAddress } from '../navigation/address.ts';

const COMMISSION = 'commissionDialog';

/**
 * Makes links like `#earth`, `#earth/tropical-archipelago`, `#reviews` and `#commission` work on the phone page.
 * Places are ids of its sections.
 * @param openRender - has to be stable, because every new one reads the address again
 */
export function usePhoneAddress(openRender: (bodyId: string, index: number) => void) {
    useEffect(() => {
        function follow() {
            const { dialogId, place, render } = readAddress(currentAddress());
            if (place) document.getElementById(hostOf(place)?.id ?? place)?.scrollIntoView();
            if (hasOpenDialog()) return;
            if (place && render !== undefined) {
                history.replaceState({ dialogDepth: 0 }, '', `#${place}`);
                openRender(place, render);
            }
            if (dialogId !== COMMISSION) return;
            history.replaceState({ dialogDepth: 0 }, '', location.pathname + location.search);
            openDialogWithHistory(COMMISSION);
        }

        follow();
        window.addEventListener('hashchange', follow);
        return () => window.removeEventListener('hashchange', follow);
    }, [openRender]);
}
