import { useEffect, useRef, useState } from 'react';
import { useHighResImage } from '../hooks/useHighResImage.ts';
import { allRenders } from '../lib/renders.ts';
import type { Render } from '../lib/renders.ts';
import { setupZoomPan } from '../lib/zoomPan.ts';
import { CloseButton, Dialog } from './dialog/Dialog.tsx';
import { openDialogWithHistory } from './dialog/dialogHistory.ts';

export function Gallery({ onCommission }: { onCommission: (render: Render) => void }) {
    const [shownRender, setShownRender] = useState(allRenders[0]);
    const [shownImage, showImage] = useHighResImage();
    const viewerImg = useRef<HTMLImageElement>(null);

    useEffect(() => setupZoomPan(viewerImg.current!), []);

    function openImage(render: Render) {
        setShownRender(render);
        showImage(render.src);
        openDialogWithHistory('galleryImageDialog');
    }

    return (
        <>
            <Dialog id="masterGalleryDialog">
                <Dialog id="galleryImageDialog" onClose={() => showImage()}>
                    <p id="zoomTip">*Try Zooming in with scroll!*</p>
                    <img id="galleryImageDialogImg" ref={viewerImg} src={shownImage} alt="Gallery Preview" draggable={false} />
                    <button className="btn btn-main viewer-commission" onClick={() => onCommission(shownRender)}>I want one like this</button>
                    <div id="naviHoldersDialogImg">
                        <CloseButton id="svgCloseGallery" />
                    </div>
                </Dialog>
                <div id="masterGalleryGrid">
                    {allRenders.map((render, index) => (
                        <img
                            key={render.src}
                            className="gallery-image"
                            src={render.src}
                            alt={`Gallery image ${index + 1}`}
                            loading="lazy"
                            draggable={false}
                            onClick={() => openImage(render)}
                        />
                    ))}
                </div>
                <div id="naviHoldersMaster" style={{ display: 'flex' }}>
                    <div id="overdriveNavi">
                        <CloseButton id="svgCloseGallery" />
                    </div>
                </div>
            </Dialog>
        </>
    );
}
