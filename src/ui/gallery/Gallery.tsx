import { useEffect, useRef, useState } from 'react';
import { bodyInfo } from '../../config/info.js';
import { paths } from '../../config/settings.js';
import { setupZoomPan } from '../../info/zoomPan.js';
import { CloseButton } from '../dialog/CloseButton.js';
import { Dialog } from '../dialog/Dialog.js';
import { openDialogWithHistory } from '../dialogHistory.js';

const IMAGES = Object.values(bodyInfo)
    .flatMap((planet) => planet.images ?? [])
    .map((image) => `${paths.images}${image}.webp`);

export function Gallery() {
    const [shownImage, setShownImage] = useState<string>();
    const viewerImg = useRef<HTMLImageElement>(null);

    useEffect(() => setupZoomPan(viewerImg.current!), []);

    function showImage(src: string) {
        setShownImage(src);
        openDialogWithHistory('galleryImageDialog');

        const highRes = new Image();
        const highResSrc = src.replace('.webp', '2.webp');

        highRes.onload = () => setShownImage((curr) => (curr === src ? highResSrc : curr));
        highRes.src = highResSrc;
    }

    return (
        <>
            <button id="masterGallery" className="nav-btn" onClick={() => openDialogWithHistory('masterGalleryDialog')}>
                Gallery
            </button>
            <Dialog id="masterGalleryDialog">
                <Dialog id="galleryImageDialog" onClose={() => setShownImage(undefined)}>
                    <p id="zoomTip">*Try Zooming in with scroll!*</p>
                    <img id="galleryImageDialogImg" ref={viewerImg} src={shownImage} alt="Gallery Preview" draggable={false} />
                    <div id="naviHoldersDialogImg">
                        <CloseButton id="svgCloseGallery" />
                    </div>
                </Dialog>
                <div id="masterGalleryGrid">
                    {IMAGES.map((src, index) => (
                        <img
                            key={src}
                            className="gallery-image"
                            src={src}
                            alt={`Gallery image ${index + 1}`}
                            loading="lazy"
                            draggable={false}
                            onClick={() => showImage(src)}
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