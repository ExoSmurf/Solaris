import { useEffect, useRef, useState } from 'react';
import { dialogAddresses, isKitchenLink, linkedWorldCode, markKitchen } from '../navigation/address.ts';

interface Page {
    isStarted: boolean;
    hasCity: boolean;
    hasNoCity: boolean;
    isCommissionOpen: boolean;
    startAtCity: () => void;
    openKitchen: () => Promise<void>;
}

/** Code of the world from the link, which the kitchen puts on the plate. The page then goes on as with a link to the kitchen. */
export const linkedWorld = linkedWorldCode();
if (linkedWorld) {
    history.replaceState(history.state, '', `/${dialogAddresses.commissionDialog}${location.search}`);
    markKitchen(true);
}

const isLinked = isKitchenLink();
if (isLinked) markKitchen(false);

/**
 * A link to the kitchen needs no clicks: the page only shows the loading, and when the city is ready, it flies there and opens the kitchen.
 * @returns whether the visitor is still on the way, so the page hides its buttons and windows. It ends also when something fails
 * or when Escape closes the commission window, which waits hidden behind.
 */
export function useKitchenLink({ isStarted, hasCity, hasNoCity, isCommissionOpen, startAtCity, openKitchen }: Page) {
    const [isArriving, setIsArriving] = useState(isLinked);
    const wasOpen = useRef(false);
    const isLeaving = useRef(false);

    useEffect(() => {
        if (!isArriving) return;
        if (hasNoCity || (wasOpen.current && !isCommissionOpen)) {
            setIsArriving(false);
            return;
        }
        wasOpen.current = isCommissionOpen;
        if (!hasCity || !isCommissionOpen || isLeaving.current) return;
        isLeaving.current = true;
        if (!isStarted) startAtCity();
        openKitchen().catch(console.error).finally(() => setIsArriving(false));
    }, [isArriving, isStarted, hasCity, hasNoCity, isCommissionOpen, startAtCity, openKitchen]);

    return isArriving;
}
