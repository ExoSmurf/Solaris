import { useState } from 'react';
import type { BodyInfo } from '../../config/info.ts';
import { surveys } from '../../config/surveys.ts';
import { useMappedPart } from '../../hooks/useMappedPart.ts';
import type { SolarScene } from '../../scene/createSolarScene.ts';
import { openDialogWithHistory } from '../dialog/dialogHistory.ts';
import { Facts, Story } from './PlanetStory.tsx';
import { SurveyMap } from './SurveyMap.tsx';
import styles from './PlanetPanel.module.css';

export function UnmappedPanel({ scene, planet, bodyId, onCook }: { scene: SolarScene; planet: BodyInfo; bodyId: string; onCook?: () => void }) {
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
