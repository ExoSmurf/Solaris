import { useEffect, useRef, useState } from 'react';
import { useHighResImage } from '../../hooks/useHighResImage.ts';
import { useSolar } from '../../hooks/useSolar.ts';
import { rendersOf } from '../../lib/renders.ts';
import type { Render } from '../../lib/renders.ts';
import { resetZoomPan, setupZoomPan } from '../../lib/zoomPan.ts';
import type { SolarScene } from '../../scene/createSolarScene.ts';
import { CloseButton } from '../dialog/Dialog.tsx';
import { Dialog } from '../dialog/Dialog.tsx';
import { openDialogWithHistory } from '../dialog/dialogHistory.ts';
import { createSlideArrow } from './slideArrow.ts';

function ArrowButton({ id, onClick }: { id: string; onClick: () => void }) {
    return (
        <svg id={id} className="svgArrow" width="20" height="20" onClick={onClick}>
            <path d="M10 20A10 10 0 1 0 0 10a10 10 0 0 0 10 10zM8.711 4.3l5.7 5.766L8.7 15.711l-1.4-1.422 4.289-4.242-4.3-4.347z" />
        </svg>
    );
}

interface PhotosProps {
    renders: Render[];
    onCommission: (render: Render) => void;
}

function Photos({ renders, onCommission }: PhotosProps) {
    const [index, setIndex] = useState(0);
    const [dialogImage, showDialogImage] = useHighResImage();
    const photo = useRef<HTMLImageElement>(null);
    const row = useRef<HTMLDivElement>(null);
    const arrow = useRef<HTMLImageElement>(null);
    const slideArrow = useRef<ReturnType<typeof createSlideArrow>>(null);

    useEffect(() => setupZoomPan(photo.current!), []);

    useEffect(() => {
        slideArrow.current = createSlideArrow(arrow.current!, row.current!, '.column');
        return slideArrow.current.dispose;
    }, []);

    function showPhoto(number: number) {
        if (renders.length === 0) return;

        const next = (number + renders.length) % renders.length;

        setIndex(next);
        showDialogImage(renders[next].src);
        resetZoomPan(photo.current!);

        slideArrow.current!.show(next);
    }

    function openPhoto(number: number) {
        openDialogWithHistory('dialogee');
        showPhoto(number);
    }

    function handleClose() {
        showDialogImage();
        slideArrow.current!.hide();
    }

    return (
        <>
            <div id="zdjecia">
                <ArrowButton id="svgRight" onClick={() => showPhoto(index + 1)} />
                <ArrowButton id="svgLeft" onClick={() => showPhoto(index - 1)} />
                {renders.map(({ src }, i) => (
                    <div key={src} className={i === index ? 'slides wyswietlanie' : 'slides'} onClick={() => openPhoto(i)}>
                        <img className="zdjecia" src={src} alt="" loading="lazy" draggable={false} />
                    </div>
                ))}
            </div>
            <Dialog id="dialogee" onClose={handleClose}>
                <p id="zoomTip">*Try Zooming in with scroll!*</p>
                <img id="dialogImg" ref={photo} src={dialogImage} alt="" draggable={false} />
                <button className="btn btn-main viewer-commission" onClick={() => onCommission(renders[index])}>I want one like this</button>
                <div className="row" id="row" ref={row}>
                    <div id="arrowSelect">
                        <img id="arrowSelectArrow" ref={arrow} src="textures/arrow.webp" alt="" draggable={false} />
                    </div>
                    {renders.map(({ src }, i) => (
                        <div key={src} className="column">
                            <img className="demo cursor" src={src} alt="" loading="lazy" draggable={false} onClick={() => showPhoto(i)} />
                        </div>
                    ))}
                </div>
                <div id="naviHolders">
                    <ArrowButton id="svgRight2" onClick={() => showPhoto(index + 1)} />
                    <CloseButton id="svgClose" />
                    <ArrowButton id="svgLeft2" onClick={() => showPhoto(index - 1)} />
                </div>
            </Dialog>
        </>
    );
}

export function PlanetPhotos({ scene, onCommission }: { scene: SolarScene; onCommission: (render: Render) => void }) {
    const { bodyId } = useSolar(scene);
    const renders = bodyId ? rendersOf(bodyId) : [];

    return <Photos key={bodyId} renders={renders} onCommission={onCommission} />;
}
