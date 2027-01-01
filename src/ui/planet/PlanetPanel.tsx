import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { bodyInfo } from '../../config/info.ts';
import type { BodyInfo } from '../../config/info.ts';
import { solarSystems } from '../../config/systems.ts';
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
import { LikeButton } from '../commission/LikeButton.tsx';
import { StationPanel } from './StationPanel.tsx';
import { SurveyMap } from './SurveyMap.tsx';
import { useLinkedRender } from './useLinkedRender.ts';
import styles from './PlanetPanel.module.css';

const VIEWER_ID = 'planetViewer';
const bodies = Object.values(solarSystems).flatMap((system) => system.bodies);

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
            <button className="link" onClick={() => window.print()}>Print it as a paper cube</button>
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
    bodyId: string;
    planet: BodyInfo;
    renders: Render[];
    /** The panel shows the ISS now, and only the spots on the planet stay. */
    isStationShown: boolean;
    references: Render[];
    onLike: (render: Render) => void;
    onCommission: () => void;
}

function RendersPanel({ scene, bodyId, planet, renders, isStationShown, ...likes }: RendersProps) {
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
        core.current?.children[index].scrollIntoView?.({ block: 'nearest', behavior: isMotionReduced() ? 'auto' : 'smooth' });
    }, [scene, index, isStationShown]);

    useEffect(() => {
        preloadImages(renders.map(({ src }) => src), index);
    }, [renders, index]);

    function choose(next: number) {
        scene.showVisitor(false);
        setIndex(next);
        scene.showRender(next);
    }

    function openViewer() {
        setIsViewerOpen(true);
        openDialogWithHistory(VIEWER_ID);
    }

    useLinkedRender(bodyId, useCallback((linked) => {
        setIndex(linked);
        openViewer();
    }, []));

    useEffect(() => {
        if (isStationShown) return;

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
    }, [renders.length, isStationShown]);

    const spots = (
        <div id="renderSpots" className={styles.spots} onClick={releaseFocus} onContextMenu={() => scene.setFocus(false)}>
            {renders.map(({ src, number }, i) => (
                <button
                    key={src}
                    aria-label={`Go to render ${number}`}
                    aria-current={i === index && !isStationShown ? 'true' : undefined}
                    onClick={() => choose(i)}
                />
            ))}
        </div>
    );
    if (isStationShown) return <>{spots}<StationPanel scene={scene} /></>;

    return (
        <>
            <svg className={styles.wire} aria-hidden="true"><path id="renderWire" /></svg>
            {spots}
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
                            data-photo={render.src}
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
                        <LikeButton render={render} references={likes.references} onToggle={likes.onLike} />
                        <button className="btn" onClick={openViewer}>Full size</button>
                    </div>
                </div>
            </section>
            <RenderViewer
                id={VIEWER_ID}
                renders={renders}
                index={isViewerOpen ? index : null}
                onIndex={setIndex}
                {...likes}
                onClose={() => setIsViewerOpen(false)}
            />
        </>
    );
}

function UnmappedPanel({ scene, planet, bodyId, onCook }: { scene: SolarScene; planet: BodyInfo; bodyId: string; onCook?: () => void }) {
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
            <section id="stationPanel" className={`${styles.panel} ${styles.unmapped}`} aria-label={planet.name}>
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
                        {onCook && <button className="btn" onClick={onCook}>Cook one yourself</button>}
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
    references: Render[];
    onLike: (render: Render) => void;
    onCommission: () => void;
    onVisit: (place: string) => void;
    /** Opens the kitchen. Missing when the city is not ready. */
    onCook?: () => void;
}

export function PlanetPanel({ scene, onVisit, onCook, ...likes }: Props) {
    const { bodyId, mode, isVisitorShown } = useSolar(scene);
    const visitor = bodies.find(({ id }) => id === bodyId)?.visitor?.model;

    useEffect(() => {
        if (mode === 'focusLock' && bodyId) preloadImages(rendersOf(bodyId).map(({ src }) => src));
    }, [mode, bodyId]);

    if (mode !== 'focused' || !bodyId) return null;

    const spot = visitor && (
        <button
            id="stationSpot"
            className={`${styles.stationSpot} ${styles.visitorSpot}`}
            aria-label="International Space Station"
            aria-pressed={isVisitorShown}
            onClick={() => onVisit(visitor)}
            onContextMenu={() => scene.setFocus(false)}
        />
    );

    const planet = bodyInfo[bodyId];
    const renders = rendersOf(bodyId);
    if (renders.length === 0) return <UnmappedPanel scene={scene} planet={planet} bodyId={bodyId} onCook={onCook} />;
    return (
        <>
            {spot}
            <RendersPanel scene={scene} bodyId={bodyId} planet={planet} renders={renders} isStationShown={isVisitorShown} {...likes} />
        </>
    );
}
