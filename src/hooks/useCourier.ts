import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import type { Render } from '../lib/renders.ts';
import type { SolarScene } from '../scene/createSolarScene.ts';
import { hasOpenDialog } from '../ui/dialog/dialogHistory.ts';
import { useSolar } from './useSolar.ts';

/** Place of the render in the panel of the planet. An open window covers it, so then there is none. */
function placeOnPage({ src }: Render) {
    const photo = hasOpenDialog() ? null : document.querySelector(`[data-photo="${src}"]`);
    return photo?.getBoundingClientRect() ?? null;
}

/**
 * Sends a small ship with every newly chosen render to the Commission button. Those chosen in a window, or on the last visit,
 * are under the button at once.
 * @param button - the Commission button
 * @param canvas - canvas over the page
 * @returns how many renders are already under the button
 */
export function useCourier(scene: SolarScene, references: Render[], button: RefObject<HTMLButtonElement | null>, canvas: RefObject<HTMLCanvasElement | null>) {
    const { hasCourier } = useSolar(scene);
    const sent = useRef<string[] | null>(null);
    const [stored, setStored] = useState<string[]>([]);

    useLayoutEffect(() => {
        if (!hasCourier) return;
        return scene.getCourier()!.attach({
            canvas: canvas.current!,
            button: button.current!,
            onStored: (src) => setStored((current) => [...current, src]),
        });
    }, [scene, hasCourier, button, canvas]);

    useLayoutEffect(() => {
        const courier = scene.getCourier();
        if (!hasCourier || !courier) return;
        const before = sent.current;
        for (const render of references) {
            if (!before?.includes(render.src)) courier.send(render, before && placeOnPage(render));
        }
        const removed = (before ?? []).filter((src) => !references.some((render) => render.src === src));
        for (const src of removed) courier.remove(src);
        if (removed.length) setStored((current) => current.filter((src) => !removed.includes(src)));
        sent.current = references.map(({ src }) => src);
    }, [scene, hasCourier, references]);

    useEffect(() => () => {
        sent.current = null;
        setStored([]);
    }, [scene]);

    const storedCount = references.filter(({ src }) => stored.includes(src)).length;
    return hasCourier ? storedCount : references.length;
}
