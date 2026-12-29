import { bodyInfo } from '../../config/info.ts';
import { paths } from '../../config/settings.ts';
import { solarSystems } from '../../config/systems.ts';
import { useSolar } from '../../hooks/useSolar.ts';
import type { SolarScene } from '../../scene/createSolarScene.ts';
import { openDialogWithHistory } from '../dialog/dialogHistory.ts';

const bodies = [...solarSystems[1].bodies, ...solarSystems[2].bodies];
const planets = bodies.filter((body) => body.showInBar !== false);

interface Props {
    scene: SolarScene;
    isStarted: boolean;
    onStart: () => void;
}

export function EntryScreen({ scene, isStarted, onStart }: Props) {
    const { loadedIds, isLoaded } = useSolar(scene);
    const current = bodies.find((body) => !loadedIds.includes(body.id));
    const steps = loadedIds.length + (isLoaded ? 1 : 0);
    const percent = (steps / (bodies.length + 1)) * 100;

    function planetClass(id: string) {
        if (loadedIds.includes(id)) return 'ready';
        return id === current?.id ? 'loading' : '';
    }

    return (
        <div id="entryScreen" className={isStarted ? 'leaving' : ''}>
            <div className="entry-panel">
                <h1>SOLARIS</h1>
                <p className="entry-tagline">Exo - Minecraft terrain &amp; renders</p>
                <p className="entry-lead">Every planet is a world. Fly there and look around.</p>

                <div className="entry-planets">
                    {planets.map(({ id }) => (
                        <img key={id} className={planetClass(id)} src={`${paths.previews}${bodyInfo[id].preview}.webp`} alt="" draggable={false} />
                    ))}
                </div>

                <div className="entry-bar">
                    <div style={{ width: `${percent}%` }} />
                </div>
                <p className={isLoaded ? 'entry-status online' : 'entry-status'}>
                    {isLoaded && 'All systems online'}
                    {!isLoaded && current && `Loading ${bodyInfo[current.id].name} ${loadedIds.length} / ${bodies.length}`}
                    {!isLoaded && !current && 'Preparing the view'}
                </p>

                <div className="entry-buttons">
                    <button onClick={() => openDialogWithHistory('masterGalleryDialog')}>Gallery</button>
                    <button id="entryStart" disabled={!isLoaded} onClick={onStart}>Start</button>
                    <button onClick={() => openDialogWithHistory('contactDialog')}>Contact</button>
                </div>
            </div>
            <p className="entry-footer">Not an official Minecraft product.</p>
        </div>
    );
}
