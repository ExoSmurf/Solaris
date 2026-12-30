import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, MouseEvent, PointerEvent } from 'react';
import { viewer } from '../../config/settings.ts';
import { useHighResImage } from '../../hooks/useHighResImage.ts';
import { preloadImages } from '../../lib/images.ts';
import type { Render } from '../../lib/renders.ts';
import { clampView, visiblePart, WHOLE_IMAGE, zoomView } from '../../lib/zoomPan.ts';
import type { View } from '../../lib/zoomPan.ts';
import { Dialog } from '../dialog/Dialog.tsx';
import { closeTopDialog } from '../dialog/dialogHistory.ts';
import { isShortcut } from '../navigation/keyboard.ts';
import styles from './RenderViewer.module.css';
import { useTouchGestures } from './useTouchGestures.ts';

const STEP_KEYS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
const MIDDLE = { x: 0, y: 0 };

function ZoomableImage({ render, onSwipe }: { render: Render; onSwipe: (step: number) => void }) {
    const src = useHighResImage(render.src);
    const box = useRef<HTMLDivElement>(null);
    const [view, setView] = useState<View>(WHOLE_IMAGE);
    const [size, setSize] = useState({ width: 1, height: 1 });
    const part = visiblePart(view, size);
    const { onTouchStart, onTouchMove, onTouchEnd } = useTouchGestures(view, setView, onSwipe);

    useEffect(() => {
        const element = box.current!;
        const measure = () => ({ width: element.clientWidth, height: element.clientHeight });

        function handleWheel(event: WheelEvent) {
            event.preventDefault();
            const rect = element.getBoundingClientRect();
            const cursor = { x: event.clientX - rect.left - rect.width / 2, y: event.clientY - rect.top - rect.height / 2 };
            setSize(measure());
            setView((current) => zoomView(current, event.deltaY < 0 ? viewer.wheelStep : 1 / viewer.wheelStep, cursor, measure()));
        }

        function handleResize() {
            setSize(measure());
            setView((current) => clampView(current, measure()));
        }

        element.addEventListener('wheel', handleWheel, { passive: false });
        window.addEventListener('resize', handleResize);
        return () => {
            element.removeEventListener('wheel', handleWheel);
            window.removeEventListener('resize', handleResize);
        };
    }, []);

    function zoomBy(factor: number) {
        const measured = { width: box.current!.clientWidth, height: box.current!.clientHeight };
        setSize(measured);
        setView(zoomView(view, factor, MIDDLE, measured));
    }

    function handleClick(event: MouseEvent) {
        if (view.zoom > 1) return;
        const rect = event.currentTarget.getBoundingClientRect();
        const cursor = { x: event.clientX - rect.left - rect.width / 2, y: event.clientY - rect.top - rect.height / 2 };
        setSize(rect);
        setView(zoomView(view, viewer.clickStep, cursor, rect));
    }

    function drag(event: PointerEvent) {
        if (event.buttons === 0) return;
        setView((current) => clampView({ ...current, x: current.x + event.movementX, y: current.y + event.movementY }, size));
    }

    function jump(event: PointerEvent) {
        if (event.buttons === 0) return;
        const map = event.currentTarget.getBoundingClientRect();
        const x = (0.5 - (event.clientX - map.left) / map.width) * size.width * view.zoom;
        const y = (0.5 - (event.clientY - map.top) / map.height) * size.height * view.zoom;
        setView(clampView({ ...view, x, y }, size));
    }

    return (
        <>
            <div
                ref={box}
                className={styles.image}
                data-zoomed={view.zoom > 1}
                style={{ '--ratio': render.ratio } as CSSProperties}
                onPointerDown={(event) => {
                    event.currentTarget.setPointerCapture(event.pointerId);
                    if (event.pointerType === 'touch') {
                        setSize(event.currentTarget.getBoundingClientRect());
                        onTouchStart(event);
                    }
                }}
                onPointerMove={(event) => (event.pointerType === 'touch' ? onTouchMove(event) : drag(event))}
                onPointerUp={onTouchEnd}
                onPointerCancel={onTouchEnd}
                onClick={handleClick}
            >
                <img
                    src={src}
                    alt={`${render.planet}, render ${render.number} of ${render.total}: ${render.description}`}
                    draggable={false}
                    style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})` }}
                />
            </div>
            <div className={styles.zoom}>
                <button className="btn" aria-label="Zoom out" aria-disabled={view.zoom === 1} onClick={() => zoomBy(1 / viewer.buttonStep)}>-</button>
                <button className="btn" aria-label="Zoom in" aria-disabled={view.zoom === viewer.maxZoom} onClick={() => zoomBy(viewer.buttonStep)}>+</button>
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
                    <span style={{ left: `${part.left}%`, top: `${part.top}%`, width: `${part.size}%`, height: `${part.size}%` }} />
                </div>
            )}
        </>
    );
}

interface ContentProps {
    renders: Render[];
    index: number;
    onIndex: (index: number) => void;
    onCommission: (render: Render) => void;
    /** False loads only the render on the screen, to save mobile data. */
    preloadsAll?: boolean;
}

function ViewerContent({ renders, index, onIndex, onCommission, preloadsAll = true }: ContentProps) {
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
            <div className={styles.bottom}>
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
                <button className="btn btn-main" onClick={() => onCommission(render)}>I want one like this</button>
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

export function RenderViewer({ id, index, onClose, ...content }: Props) {
    return (
        <Dialog id={id} label="Render viewer" className={styles.viewer} onClose={onClose}>
            {index !== null && <ViewerContent index={index} {...content} />}
        </Dialog>
    );
}
