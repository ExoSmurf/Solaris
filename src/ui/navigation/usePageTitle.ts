import { useEffect, useState } from 'react';
import { bodyInfo } from '../../config/info.ts';
import { pageTitle } from '../../config/site.ts';
import { useSolar } from '../../hooks/useSolar.ts';
import type { SolarScene } from '../../scene/createSolarScene.ts';
import { useDialogOpen } from '../dialog/useDialogOpen.ts';
import { hostOf, placeOf } from './address.ts';

/** White cube for everything that is not a world. */
const PLAIN_ICON = '/icons/white-cube.png';

/**
 * The tab of the browser shows where the visitor is: the name of the place in the title, and the world as the icon.
 */
export function usePageTitle(scene: SolarScene, isStarted: boolean) {
    const place = placeOf(useSolar(scene));
    const [entryTitle] = useState(() => document.title);
    const isGalleryOpen = useDialogOpen('galleryDialog');
    const isCommissionOpen = useDialogOpen('commissionDialog');
    const isKitchenOpen = useDialogOpen('kitchenDialog');
    const windowName = (isKitchenOpen && 'World kitchen') || (isCommissionOpen && 'Commission a world') || (isGalleryOpen && 'Gallery');
    const host = hostOf(place);
    const planetName = host ? 'International Space Station' : bodyInfo[place]?.name;

    const isAtWorld = isStarted && !windowName && place !== 'reviews';
    const world = isAtWorld ? host?.id ?? (place || 'sun') : null;

    useEffect(() => {
        if (!isStarted && !windowName) {
            document.title = entryTitle;
            return;
        }
        document.title = pageTitle(windowName || planetName || (place && 'Reviews'));
    }, [isStarted, windowName, planetName, place, entryTitle]);

    useEffect(() => {
        const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
        if (!icon) return;
        icon.removeAttribute('type');
        icon.href = world ? `/planets/${world}/preview.webp` : PLAIN_ICON;
    }, [world]);
}
