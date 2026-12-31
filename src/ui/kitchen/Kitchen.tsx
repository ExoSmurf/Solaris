import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { brushes } from '../../config/kitchen.ts';
import type { Tool } from '../../config/kitchen.ts';
import type { CookedWorld, Kitchen as KitchenScene } from '../../scene/kitchen/createKitchen.ts';
import { closeTopDialog, isDialogOpen } from '../dialog/dialogHistory.ts';
import { Jars } from './Jars.tsx';
import styles from './Kitchen.module.css';
import { ShapePicker } from './ShapePicker.tsx';
import { useGuide } from './useGuide.ts';

interface Props {
    kitchen: KitchenScene;
    onOrder: (world: CookedWorld) => void;
}

/** The kitchen over the plate: shapes, jars, the ticket and the guide. The plate itself is drawn by the scene. */
export function Kitchen({ kitchen, onOrder }: Props) {
    const { tool, kinds, size, shape, name, note, ticket, isReady, isServed, canUndo, hasPoured, hasTurned, isGuideAway } = useSyncExternalStore(kitchen.subscribe, kitchen.getSnapshot);
    const surface = useRef<HTMLDivElement>(null);
    const canvas = useRef<HTMLCanvasElement>(null);
    const [isOrdering, setIsOrdering] = useState(false);
    const { text, learn, poke } = useGuide(kitchen, isReady);

    useEffect(() => kitchen.attach(surface.current!, canvas.current!), [kitchen]);

    useEffect(() => {
        if (hasPoured) learn('pour');
    }, [hasPoured, learn]);

    useEffect(() => {
        if (hasTurned) learn('turn');
    }, [hasTurned, learn]);

    useEffect(() => {
        if (!isReady) return;
        function onKeyDown(event: KeyboardEvent) {
            if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
                event.preventDefault();
                kitchen.undo();
            }
            if (event.key === '[') kitchen.setSize(size - 1);
            if (event.key === ']') kitchen.setSize(size + 1);
        }
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [kitchen, isReady, size]);

    function choose(next: Tool, kind?: number) {
        kitchen.setTool(next, kind);
        if (kind !== undefined) learn('kinds');
        if (!(next in kinds)) learn('tools');
    }

    function changeShape(change: () => void) {
        change();
        learn('shape');
    }

    function serve() {
        kitchen.serve();
        learn('serve');
    }

    async function order() {
        setIsOrdering(true);
        try {
            const world = await kitchen.order();
            if (!world) return;
            onOrder(world);
            if (isDialogOpen('kitchenDialog')) closeTopDialog();
        } finally {
            setIsOrdering(false);
        }
    }

    return (
        <div className={isReady ? styles.kitchen : `${styles.kitchen} ${styles.flying}`}>
            <div ref={surface} className={styles.surface} />
            <button className={`btn ${styles.leave}`} onClick={closeTopDialog}>Back to the brief</button>

            {isServed ? (
                <section className={styles.dish} aria-live="polite">
                    <h2>{name}</h2>
                    <p>{note}</p>
                    <button className="btn btn-main" disabled={isOrdering} onClick={order}>Order this world</button>
                    <button className="btn" onClick={kitchen.goOnCooking}>Cook some more</button>
                </section>
            ) : (
                <>
                    <header className={styles.title} data-lesson="title">
                        <h2>World kitchen</h2>
                        <p>Cook a rough version of your world. I will build the real one.</p>
                    </header>
                    <ShapePicker heights={kitchen.heights} chosen={shape} onChoose={(next) => changeShape(() => kitchen.setShape(next))} />
                    <section className={styles.ticket} aria-label="Your world">
                        <h2>{name || 'On the plate'}</h2>
                        {ticket.length ? (
                            <ul>{ticket.map((row) => <li key={row.name}><span>{row.name}</span>{row.amount}</li>)}</ul>
                        ) : (
                            <p>Nothing on it yet. Pick a block and hold the mouse over the plate.</p>
                        )}
                        <button className="btn btn-main" data-lesson="serve" onClick={serve}>Serve</button>
                    </section>
                    <div className={styles.counter}>
                        <div className={styles.surprise}>
                            <button className="btn btn-main" onClick={() => changeShape(kitchen.surprise)}>Surprise me</button>
                            <button className="btn" onClick={() => changeShape(kitchen.surpriseHere)}>on this shape</button>
                        </div>
                        <div className={styles.back}>
                            <button className="btn" aria-disabled={!canUndo} title="Ctrl+Z" onClick={kitchen.undo}>Undo</button>
                            <button className="btn" onClick={kitchen.startOver}>Start over</button>
                        </div>
                        <Jars tool={tool} kinds={kinds} onChoose={choose} />
                        <div className={styles.sizes} role="group" aria-label="Brush size">
                            {brushes.sizes.map((label, i) => <button key={label} className="btn" aria-pressed={i === size} onClick={() => kitchen.setSize(i)}>{label}</button>)}
                        </div>
                    </div>
                </>
            )}

            <canvas ref={canvas} className={styles.guide} aria-hidden="true" />
            <button
                className={styles.poke}
                aria-label="Poke the guide"
                onClick={(event) => {
                    const { left, width } = event.currentTarget.getBoundingClientRect();
                    poke(event.detail === 0 || event.clientX < left + width / 2 ? -1 : 1);
                }}
            />
            <p className={styles.speech} role="status" hidden={!text || isGuideAway || isServed}>{text}</p>
        </div>
    );
}
