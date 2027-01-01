import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, MouseEvent, PointerEvent, SetStateAction } from 'react';
import { viewer } from '../../config/settings.ts';
import { useHighResImage } from '../../hooks/useHighResImage.ts';
import { preloadImages } from '../../lib/images.ts';
import type { Render } from '../../lib/renders.ts';
import { clampView, frameOf, maxZoomOf, visiblePart, WHOLE_IMAGE, zoomView } from '../../lib/zoomPan.ts';
import type { Frame, View } from '../../lib/zoomPan.ts';
import { LikeButton } from '../commission/LikeButton.tsx';
import { Dialog } from '../dialog/Dialog.tsx';
import { closeTopDialog } from '../dialog/dialogHistory.ts';
import { useDialogOpen } from '../dialog/useDialogOpen.ts';
import { addressOf } from '../navigation/address.ts';
import { isShortcut } from '../navigation/keyboard.ts';
import { CopyLink } from './CopyLink.tsx';
import styles from './RenderViewer.module.css';
import { useTouchGestures } from './useTouchGestures.ts';

const STEP_KEYS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
const MIDDLE = { x: 0, y: 0 };

function ZoomableImage({ render, onSwipe }: { render: Render; onSwipe: (step: number) => void }) {
    const src = useHighResImage(render.src);
    const stage = useRef<HTMLDivElement>(null);
    const image = useRef<HTMLDivElement>(null);
    const [view, setView] = useState<View>(WHOLE_IMAGE);
    const [isEased, setIsEased] = useState(false);
    const [frame, setFrame] = useState<Frame>({ width: 1, height: 1, left: -0.5, right: 0.5, top: -0.5, bottom: 0.5 });
    const part = visiblePart(view, frame);
    const { onTouchStart, onTouchMove, onTouchEnd } = useTouchGestures(view, measure, show, onSwipe);

    /** Eased only after a single click or release. Under a moving hand the image must not lag. */
    function show(next: SetStateAction<View>, eased = false) {
        setIsEased(eased);
        setView(next);
    }

    function measure() {
        const measured = frameOf(stage.current!.getBoundingClientRect(), image.current!.getBoundingClientRect());
        setFrame(measured);
        return measured;
    }

    /** Position of the cursor from the middle of the whole image. */
    function cursorOf({ clientX, clientY }: { clientX: number; clientY: number }) {
        const { left, top, width, height } = image.current!.getBoundingClientRect();
        return { x: clientX - left - width / 2, y: clientY - top - height / 2 };
    }

    useEffect(() => {
        const element = stage.current!;

        function handleWheel(event: WheelEvent) {
            event.preventDefault();
            const measured = measure();
            const cursor = cursorOf(event);
            show((current) => zoomView(current, event.deltaY < 0 ? viewer.wheelStep : 1 / viewer.wheelStep, cursor, measured));
        }

        function handleResize() {
            const measured = measure();
            show((current) => clampView(current, measured));
        }

        element.addEventListener('wheel', handleWheel, { passive: false });
        window.addEventListener('resize', handleResize);
        return () => {
            element.removeEventListener('wheel', handleWheel);
            window.removeEventListener('resize', handleResize);
        };
    }, []);

    function zoomBy(factor: number) {
        show(zoomView(view, factor, MIDDLE, measure()), true);
    }

    function handleClick(event: MouseEvent) {
        const cursor = cursorOf(event);
        const measured = measure();
        const isOutside = Math.abs(cursor.x) > measured.width / 2 || Math.abs(cursor.y) > measured.height / 2;
        if (view.zoom > 1 || isOutside) return;
        show(zoomView(view, viewer.clickStep, cursor, measured), true);
    }

    function drag(event: PointerEvent) {
        if (event.buttons === 0) return;
        show((current) => clampView({ ...current, x: current.x + event.movementX, y: current.y + event.movementY }, frame));
    }

    function jump(event: PointerEvent) {
        if (event.buttons === 0) return;
        const map = event.currentTarget.getBoundingClientRect();
        const x = (0.5 - (event.clientX - map.left) / map.width) * frame.width * view.zoom;
        const y = (0.5 - (event.clientY - map.top) / map.height) * frame.height * view.zoom;
        show(clampView({ ...view, x, y }, frame));
    }

    return (
        <>
            <div
                ref={stage}
                className={styles.stage}
                data-zoomed={view.zoom > 1}
                style={{ '--ratio': render.ratio } as CSSProperties}
                onPointerDown={(event) => {
                    event.currentTarget.setPointerCapture(event.pointerId);
                    if (event.pointerType === 'touch') onTouchStart(event);
                }}
                onPointerMove={(event) => (event.pointerType === 'touch' ? onTouchMove(event) : drag(event))}
                onPointerUp={onTouchEnd}
                onPointerCancel={onTouchEnd}
                onClick={handleClick}
            >
                <div ref={image} className={styles.image}>
                    <img
                        src={src}
                        alt={`${render.planet}, render ${render.number} of ${render.total}: ${render.description}`}
                        draggable={false}
                        data-eased={isEased}
                        style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})` }}
                    />
                </div>
            </div>
            <div className={styles.zoom}>
                <button className="btn" aria-label="Zoom out" aria-disabled={view.zoom === 1} onClick={() => zoomBy(1 / viewer.buttonStep)}>-</button>
                <button className="btn" aria-label="Zoom in" aria-disabled={view.zoom === maxZoomOf(frame)} onClick={() => zoomBy(viewer.buttonStep)}>+</button>
                <button className="btn" onClick={closeTopDialog}>Close</button>
            </div>
            {view.zoom > 1 && (
                <div
                    className={styles.map}
                    style={{ aspectRatio: render.ratio, backgroundImage: `url("${render.src}")` }}
                    aria-hidden="true"
                    onPointerDown={jump}
                    onPointerMove={jump}
                >
                    <span style={{ left: `${part.left}%`, top: `${part.top}%`, width: `${part.width}%`, height: `${part.height}%` }} />
                </div>
            )}
        </>
    );
}

interface ContentProps {
    renders: Render[];
    index: number;
    onIndex: (index: number) => void;
    /** Renders that the client has chosen for the brief. */
    references: Render[];
    onLike: (render: Render) => void;
    onCommission: () => void;
    /** False loads only the render on the screen, to save mobile data. */
    preloadsAll?: boolean;
}

function ViewerContent({ renders, index, onIndex, references, onLike, onCommission, preloadsAll = true }: ContentProps) {
    const content = useRef<HTMLDivElement>(null);
    const film = useRef<HTMLDivElement>(null);
    const render = renders[index];
    const showNext = (step: number) => onIndex((index + step + renders.length) % renders.length);

    useEffect(() => {
        content.current!.focus();
    }, []);

    useEffect(() => {
        film.current?.children[index]?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
    }, [index]);

    useEffect(() => {
        if (preloadsAll) preloadImages(renders.map(({ src }) => src), index);
    }, [renders, index, preloadsAll]);

    function handleKey(event: KeyboardEvent) {
        const step = STEP_KEYS[event.key];
        if (!step || isShortcut(event)) return;
        event.preventDefault();
        showNext(step);
    }

    return (
        <div ref={content} className={styles.content} tabIndex={-1} onKeyDown={handleKey}>
            <ZoomableImage key={render.src} render={render} onSwipe={(step) => renders.length > 1 && showNext(step)} />
            <p className={styles.title} aria-live="polite">{render.planet} <span>{render.number} / {render.total}</span></p>
            {renders.length > 1 && (
                <>
                    <button className={`btn ${styles.previous}`} aria-label="Previous render" onClick={() => showNext(-1)}>
                        <span className={styles.arrow}>&lt;</span><span className={styles.phoneOnly}>Previous</span>
                    </button>
                    <button className={`btn ${styles.next}`} aria-label="Next render" onClick={() => showNext(1)}>
                        <span className={styles.arrow}>&gt;</span><span className={styles.phoneOnly}>Next</span>
                    </button>
                    <p className={`${styles.hint} ${styles.phoneOnly}`} aria-hidden="true">Swipe for more</p>
                </>
            )}
            <div className={styles.bottom} data-chosen={references.length > 0}>
                <div className={styles.film} ref={film}>
                    {renders.length > 1 && renders.map(({ src, number }, i) => (
                        <button
                            key={src}
                            aria-label={`Render ${number}`}
                            aria-current={i === index ? 'true' : undefined}
                            style={{ backgroundImage: `url("${src}")` }}
                            onClick={() => onIndex(i)}
                        />
                    ))}
                </div>
                <CopyLink key={render.address} address={render.address} />
                <LikeButton render={render} references={references} onToggle={onLike} />
                {references.length > 0 && <button className="btn" onClick={onCommission}>Commission ({references.length})</button>}
            </div>
        </div>
    );
}

interface Props extends Omit<ContentProps, 'index'> {
    id: string;
    /** Null when the viewer is closed. */
    index: number | null;
    onClose: () => void;
}

/** Full size renders. While the viewer is open, the address of the page is the one of the shown render. */
export function RenderViewer({ id, index, onClose, ...content }: Props) {
    const isOpen = useDialogOpen(id);
    const address = index === null ? null : content.renders[index].address;

    useEffect(() => {
        if (isOpen && address) history.replaceState(history.state, '', addressOf(address));
    }, [isOpen, address]);

    return (
        <Dialog id={id} label="Render viewer" className={styles.viewer} onClose={onClose}>
            {index !== null && <ViewerContent index={index} {...content} />}
        </Dialog>
    );
}
