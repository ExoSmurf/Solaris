import { useEffect, useLayoutEffect, useRef } from 'react';
import { bodyInfo } from '../../config/info.ts';
import { hud, paths } from '../../config/settings.ts';
import { useSolar } from '../../hooks/useSolar.ts';
import type { SolarScene } from '../../scene/createSolarScene.ts';
import { fitTextToWidth } from '../../lib/fitText.ts';
import { createImagePreloader, planetImageUrls } from '../../lib/images.ts';
import type { Render } from '../../lib/renders.ts';
import { createScrambler } from '../../lib/scrambleText.ts';
import { scaledHud } from '../../lib/uiScale.ts';
import { PlanetCards } from './PlanetCards.tsx';
import { PlanetDescription } from './PlanetCards.tsx';
import { PlanetPhotos } from './PlanetPhotos.tsx';

const imagePreloader = createImagePreloader();

interface Props {
    scene: SolarScene;
    onCommission: (render: Render) => void;
}

export function InfoPanel({ scene, onCommission }: Props) {
    const { bodyId, mode } = useSolar(scene);
    const cards = useRef<HTMLDivElement>(null);
    const description = useRef<HTMLDivElement>(null);
    const isFocused = mode === 'focused';
    const visibility = { display: isFocused ? 'block' : 'none' };

    useEffect(() => {
        if (mode !== 'focusLock' || !bodyId) return;

        imagePreloader.preload(paths.cardTextures);
        imagePreloader.preload(planetImageUrls(bodyInfo[bodyId].images, paths.images));
    }, [mode, bodyId]);

    useLayoutEffect(() => {
        if (!isFocused) return;
        for (const text of cards.current!.querySelectorAll<HTMLElement>('.inspekcja')) {
            fitTextToWidth(text, text.parentElement!, scaledHud().fit);
        }

        const scrambler = createScrambler();

        scrambler.reveal([cards.current!, description.current!], hud.scramble.duration, hud.scramble.delay);

        return scrambler.cancel;
    }, [isFocused]);

    return (
        <>
            <div id='inspekcja' style={visibility}>
                <PlanetPhotos scene={scene} onCommission={onCommission} />
                <div id='podZdjeciem' ref={cards}>
                    <PlanetCards scene={scene} />
                </div>
            </div>
            <div id='inspekcjaDane' ref={description} style={visibility}>
                <PlanetDescription scene={scene} />
            </div>
        </>
    );
}