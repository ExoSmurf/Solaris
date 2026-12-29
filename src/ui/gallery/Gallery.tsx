import { useEffect, useRef } from 'react';
import { bodyInfo } from '../../config/info.js';
import { paths } from '../../config/settings.js';
import { useHighResImage } from '../../hooks/useHighResImage.ts';
import { setupZoomPan } from '../../info/zoomPan.js';
import { CloseButton } from '../dialog/CloseButton.js';
import { Dialog } from '../dialog/Dialog.js';
import { openDialogWithHistory } from '../dialogHistory.js';

const IMAGES = Object.values(bodyInfo)
    .flatMap((planet) => planet.images ?? [])
    .map((image) => `${paths.images}${image}.webp`);

export function Gallery() {
    const [shownImage, showImage] = useHighResImage();
    const viewerImg = useRef<HTMLImageElement>(null);

    useEffect(() => setupZoomPan(viewerImg.current!), []);

    function openImage(src: string) {
        showImage(src);
        openDialogWithHistory('galleryImageDialog');
    }

    return (
        <>
            <button id="masterGallery" className="nav-btn" onClick={() => openDialogWithHistory('masterGalleryDialog')}>
                Gallery
            </button>
            <Dialog id="masterGalleryDialog">
                <Dialog id="galleryImageDialog" onClose={() => showImage()}>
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
                            onClick={() => openImage(src)}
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