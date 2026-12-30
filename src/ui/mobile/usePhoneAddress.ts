import { useEffect } from 'react';
import { hasOpenDialog, openDialogWithHistory } from '../dialog/dialogHistory.ts';
import { readAddress } from '../navigation/address.ts';

const COMMISSION = 'commissionDialog';

/**
 * Makes links like `#earth`, `#reviews` and `#commission` work on the phone page. Places are ids of its sections.
 */
export function usePhoneAddress() {
    useEffect(() => {
        function follow() {
            const { dialogId, place } = readAddress(location.hash);
            if (place) document.getElementById(place)?.scrollIntoView();
            if (dialogId !== COMMISSION || hasOpenDialog()) return;
            history.replaceState({ dialogDepth: 0 }, '', location.pathname + location.search);
            openDialogWithHistory(COMMISSION);
        }

        follow();
        window.addEventListener('hashchange', follow);
        return () => window.removeEventListener('hashchange', follow);
    }, []);
}
