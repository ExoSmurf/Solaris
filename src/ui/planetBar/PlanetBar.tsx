import { bodyInfo } from '../../config/info.js';
import { paths } from '../../config/settings.js';
import { solarSystems } from '../../config/systems.js';
import { useSolar } from '../../hooks/useSolar.ts';
import type { SolarScene } from '../../scene/createSolarScene.ts';

const PREVIEW_STYLE = { marginRight: 'calc(8 * var(--u))', alignSelf: 'center' };

/**
 * Dolny pasek: przyciski planet pokazanego układu (bez księżyców).
 */
export function PlanetBar({ scene }: { scene: SolarScene }) {
    const { solarNo, targetIndex, isBusy, isLoaded } = useSolar(scene);
    if (!isLoaded) return null;

    return solarSystems[solarNo].bodies.map((body, index) => {
        if (body.showInBar === false) return null;
        const { name, preview = paths.defaultPreview } = bodyInfo[body.id];
        let className = 'planetBar-btn';
        if (index === targetIndex) className += ' active';
        if (isBusy) className += ' disabled';

        return (
            <button key={body.id} className={className} onClick={() => scene.select(index, { fast: true })}>
                <img src={`${paths.previews}${preview}.webp`} alt="" style={PREVIEW_STYLE} draggable={false} />
                <span className="planetBar-name">{name}</span>
            </button>
        );
    });
}
