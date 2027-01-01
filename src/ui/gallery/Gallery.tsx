import { useRef, useState } from 'react';
import { bodyInfo } from '../../config/info.ts';
import { previewUrl } from '../../lib/images.ts';
import { rendersOf } from '../../lib/renders.ts';
import type { Render } from '../../lib/renders.ts';
import { Dialog } from '../dialog/Dialog.tsx';
import { closeTopDialog, openDialogWithHistory } from '../dialog/dialogHistory.ts';
import { renderCount } from '../navigation/levels.ts';
import { RenderViewer } from '../viewer/RenderViewer.tsx';
import styles from './Gallery.module.css';

const VIEWER_ID = 'galleryViewer';
const worlds = Object.keys(bodyInfo)
    .map((id) => ({ id, name: bodyInfo[id].name, renders: rendersOf(id) }))
    .filter(({ renders }) => renders.length > 0);

interface Props {
    references: Render[];
    onLike: (render: Render) => void;
    onCommission: () => void;
    /** Missing before the start, when the camera cannot fly yet. */
    onFlyTo?: (bodyId: string) => void;
}

export function Gallery({ onFlyTo, ...likes }: Props) {
    const [shown, setShown] = useState<{ renders: Render[]; index: number } | null>(null);
    const list = useRef<HTMLDivElement>(null);

    function openRender(renders: Render[], index: number) {
        setShown({ renders, index });
        openDialogWithHistory(VIEWER_ID);
    }

    return (
        <>
            <Dialog id="galleryDialog" label="Gallery" className={styles.gallery}>
                <header className={styles.header}>
                    <h2>Gallery</h2>
                    <nav aria-label="Jump to a world">
                        {worlds.map(({ id, name, renders }, i) => (
                            <button key={id} className="btn" onClick={() => list.current!.children[i].scrollIntoView({ behavior: 'smooth' })}>
                                {name} {renders.length}
                            </button>
                        ))}
                    </nav>
                    <button className="btn" onClick={closeTopDialog}>Close</button>
                </header>
                <div className={styles.worlds} ref={list}>
                    {worlds.map(({ id, name, renders }) => (
                        <section key={id} aria-label={name}>
                            <div className={styles.world}>
                                <img src={previewUrl(id)} alt="" draggable={false} />
                                <h3>{name}</h3>
                                <p>{renderCount(id)}</p>
                                {onFlyTo && (
                                    <button
                                        className="btn"
                                        onClick={() => {
                                            closeTopDialog();
                                            onFlyTo(id);
                                        }}
                                    >
                                        Fly there
                                    </button>
                                )}
                            </div>
                            <div className={styles.renders}>
                                {renders.map(({ src, number, total, ratio, description }, index) => (
                                    <button
                                        key={src}
                                        aria-label={`Open ${name}, render ${number} of ${total}`}
                                        style={{ aspectRatio: ratio, flexGrow: ratio * 100, flexBasis: `${ratio * 20}rem`, maxWidth: `${ratio * 32}rem` }}
                                        onClick={() => openRender(renders, index)}
                                    >
                                        <img src={src} alt={description} loading="lazy" draggable={false} />
                                    </button>
                                ))}
                            </div>
                        </section>
                    ))}
                </div>
            </Dialog>
            <RenderViewer
                id={VIEWER_ID}
                renders={shown?.renders ?? []}
                index={shown?.index ?? null}
                onIndex={(index) => setShown((current) => current && { ...current, index })}
                {...likes}
                onClose={() => setShown(null)}
            />
        </>
    );
}
