import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { bodyInfo } from '../../config/info.ts';
import type { BodyInfo } from '../../config/info.ts';
import { surveys } from '../../config/surveys.ts';
import { useHighResImage } from '../../hooks/useHighResImage.ts';
import { useMappedPart } from '../../hooks/useMappedPart.ts';
import { useSolar } from '../../hooks/useSolar.ts';
import { preloadImages } from '../../lib/images.ts';
import { isMotionReduced } from '../../lib/reducedMotion.ts';
import { rendersOf } from '../../lib/renders.ts';
import type { Render } from '../../lib/renders.ts';
import type { SolarScene } from '../../scene/createSolarScene.ts';
import { openDialogWithHistory } from '../dialog/dialogHistory.ts';
import { isShortcut, releaseFocus } from '../navigation/keyboard.ts';
import { RenderViewer } from '../viewer/RenderViewer.tsx';
import { coreLayout } from './coreLayout.ts';
import { planetFacts } from './planetFacts.ts';
import { SurveyMap } from './SurveyMap.tsx';
import styles from './PlanetPanel.module.css';

const VIEWER_ID = 'planetViewer';

function Facts({ planet }: { planet: BodyInfo }) {
    return (
        <dl className={styles.facts}>
            {planetFacts(planet).map(([label, value]) => (
                <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                </div>
            ))}
        </dl>
    );
}

function Story({ planet, children }: { planet: BodyInfo; children?: ReactNode }) {
    return (
        <div className={styles.story} tabIndex={0} role="region" aria-label={`Story of ${planet.name}`}>
            <p>{planet.text}</p>
            {children}
        </div>
    );
}

function Name({ planet }: { planet: BodyInfo }) {
    return (
        <div className={styles.name}>
            <h2>{planet.name}</h2>
            <span>{planet.code}</span>
        </div>
    );
}

interface RendersProps {
    scene: SolarScene;
    planet: BodyInfo;
    renders: Render[];
    onCommission: (render: Render) => void;
}

function RendersPanel({ scene, planet, renders, onCommission }: RendersProps) {
    const [index, setIndex] = useState(0);
    const [isViewerOpen, setIsViewerOpen] = useState(false);
    const [isStoryOpen, setIsStoryOpen] = useState(false);
    const core = useRef<HTMLOListElement>(null);
    const render = renders[index];
    const photoSrc = useHighResImage(render.src);
    const { columns, rows, height, hasGap } = coreLayout(renders.length);
    const layerRows = `repeat(${rows}, ${height * 100}%)`;

    useEffect(() => {
        scene.showRender(index);
        core.current!.children[index].scrollIntoView?.({ block: 'nearest', behavior: isMotionReduced() ? 'auto' : 'smooth' });
    }, [scene, index]);

    useEffect(() => {
        preloadImages(renders.map(({ src }) => src), index);
    }, [renders, index]);

    function choose(next: number) {
        setIndex(next);
        scene.showRender(next);
    }

    function openViewer() {
        setIsViewerOpen(true);
        openDialogWithHistory(VIEWER_ID);
    }

    useEffect(() => {
        function handleKey(event: KeyboardEvent) {
            if (isShortcut(event) || document.querySelector('dialog[open]')) return;
            const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
            if (step && !(event.target as Element).closest('[role="region"]')) {
                event.preventDefault();
                setIndex((current) => (current + step + renders.length) % renders.length);
            }
            if (event.key === 'Enter' && !(event.target as Element).closest('button, a')) openViewer();
        }

        window.addEventListener('keydown', handleKey);
        return () => window.removeEventListener('keydown', handleKey);
    }, [renders.length]);

    return (
        <>
            <svg className={styles.wire} aria-hidden="true"><path id="renderWire" /></svg>
            <div id="renderSpots" className={styles.spots} onClick={releaseFocus} onContextMenu={() => scene.setFocus(false)}>
                {renders.map(({ src, number }, i) => (
                    <button
                        key={src}
                        aria-label={`Go to render ${number}`}
                        aria-current={i === index ? 'true' : undefined}
                        onClick={() => choose(i)}
                    />
                ))}
            </div>
            <section className={styles.panel} aria-label={planet.name} onClick={releaseFocus}>
                <ol
                    className={styles.core}
                    ref={core}
                    aria-label={`Renders of ${planet.name}`}
                    data-columns={columns}
                    data-gap={hasGap}
                    style={{ gridTemplateRows: hasGap && columns === 1 ? `1fr ${layerRows} 1fr` : layerRows }}
                >
                    {renders.map(({ src, number }, i) => (
                        <li key={src}>
                            <button
                                data-render-layer
                                aria-label={`Render ${number}`}
                                aria-current={i === index ? 'true' : undefined}
                                style={{ backgroundImage: `url("${src}")` }}
                                onClick={() => choose(i)}
                            />
                        </li>
                    ))}
                </ol>
                <div className={styles.main}>
                    {isStoryOpen ? <Story planet={planet}><Facts planet={planet} /></Story> : (
                        <button
                            className={styles.photo}
                            aria-label={`Open render ${render.number} of ${render.total} in full size`}
                            style={{ backgroundImage: `url("${photoSrc}")` }}
                            onClick={openViewer}
                            onWheel={(event) => event.deltaY < 0 && openViewer()}
                        >
                            <svg viewBox="0 0 16 16" aria-hidden="true">
                                <path d="M5 1h4v1h2v2h1v4h-1v2h1v1h1v1h1v1h1v2h-2v-1h-1v-1h-1v-1h-1v-1h-1v1H5v-1H3V9H2V5h1V3h2zM5 3v1H4v5h1v1h4V9h1V4H9V3z" />
                                <path d="M6 4h2v2h1v1H8v2H6V7H5V6h1z" />
                            </svg>
                            <span>{render.number} / {render.total}</span>
                        </button>
                    )}
                    <Name planet={planet} />
                    <div>
                        {!isStoryOpen && <p className={styles.lead}>{planet.text}</p>}
                        <button className="link" aria-expanded={isStoryOpen} onClick={() => setIsStoryOpen(!isStoryOpen)}>
                            {isStoryOpen ? 'Back to the render' : 'Read the full story'}
                        </button>
                    </div>
                    <div className={styles.actions}>
                        <button className="btn btn-main" onClick={() => onCommission(render)}>I want one like this</button>
                        <button className="btn" onClick={openViewer}>Full size</button>
                    </div>
                </div>
            </section>
            <RenderViewer
                id={VIEWER_ID}
                renders={renders}
                index={isViewerOpen ? index : null}
                onIndex={setIndex}
                onCommission={onCommission}
                onClose={() => setIsViewerOpen(false)}
            />
        </>
    );
}

function UnmappedPanel({ scene, planet, bodyId }: { scene: SolarScene; planet: BodyInfo; bodyId: string }) {
    const [isStoryOpen, setIsStoryOpen] = useState(false);
    const mapped = useMappedPart(scene);
    const survey = surveys[bodyId];

    return (
        <>
            {survey && (
                <>
                    <svg className={styles.wire} aria-hidden="true"><path id="stationLine" /></svg>
                    <div id="stationSpot" className={styles.stationSpot} />
                    <div className={styles.caption}>
                        <strong>{survey.title}</strong>
                        <p>{survey.note}</p>
                    </div>
                </>
            )}
            <section id="surveyPanel" className={`${styles.panel} ${styles.unmapped}`} aria-label={planet.name}>
                <div className={styles.main}>
                    {survey && <SurveyMap colors={survey.colors} mapped={mapped} />}
                    <div className={styles.name}>
                        <h2>{planet.name}</h2>
                        {survey && <span className={styles.mapped} aria-hidden="true">{Math.round(mapped * 100)}% mapped</span>}
                    </div>
                    <p>No renders yet. {!survey && 'Got an idea for one?'}</p>
                    {survey && <p className={styles.idea}>{survey.invite}</p>}
                    <div className={styles.actions}>
                        <button className="btn btn-main" onClick={() => openDialogWithHistory('commissionDialog')}>Commission a world</button>
                    </div>
                    <div>
                        <button className="link" aria-expanded={isStoryOpen} onClick={() => setIsStoryOpen(!isStoryOpen)}>
                            {isStoryOpen ? 'Read less' : 'Read more'}
                        </button>
                    </div>
                    {isStoryOpen && <Story planet={planet}><Facts planet={planet} /></Story>}
                </div>
            </section>
        </>
    );
}

interface Props {
    scene: SolarScene;
    onCommission: (render: Render) => void;
}

export function PlanetPanel({ scene, onCommission }: Props) {
    const { bodyId, mode } = useSolar(scene);

    useEffect(() => {
        if (mode === 'focusLock' && bodyId) preloadImages(rendersOf(bodyId).map(({ src }) => src));
    }, [mode, bodyId]);

    if (mode !== 'focused' || !bodyId) return null;

    const planet = bodyInfo[bodyId];
    const renders = rendersOf(bodyId);
    if (renders.length === 0) return <UnmappedPanel scene={scene} planet={planet} bodyId={bodyId} />;
    return <RendersPanel scene={scene} planet={planet} renders={renders} onCommission={onCommission} />;
}
