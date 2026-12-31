import { createPortal } from 'react-dom';
import { bodyInfo } from '../../config/info.ts';
import { siteUrl } from '../../config/site.ts';
import { useSolar } from '../../hooks/useSolar.ts';
import type { SolarScene } from '../../scene/createSolarScene.ts';
import { FACE, corner, folds, page, tabs } from './net.ts';
import styles from './PrintSheet.module.css';

const address = new URL(siteUrl).host;

/**
 * What the printer gets instead of the page: the world in front of the camera as a cube to cut out and glue.
 * The picture loads together with the page, because the browser does not wait for it when somebody prints.
 */
export function PrintSheet({ scene }: { scene: SolarScene }) {
    const { bodyId, isLoaded } = useSolar(scene);
    if (!isLoaded || !bodyId) return null;

    return createPortal(
        <div id="printSheet" className={styles.sheet} aria-hidden="true">
            <img
                src={`/planets/${bodyId}/print.webp`}
                alt=""
                fetchPriority="low"
                style={{
                    left: `${(corner[0] / page.width) * 100}%`,
                    top: `${(corner[1] / page.height) * 100}%`,
                    width: `${((FACE * 4) / page.width) * 100}%`,
                }}
            />
            <svg viewBox={`0 0 ${page.width} ${page.height}`}>
                {tabs.map((path) => <path key={path} className={styles.tab} d={path} />)}
                <path className={styles.fold} d={folds} />
                <text className={styles.name} x="126" y="24">{bodyInfo[bodyId].name}</text>
                <text x="126" y="36">Cut it out, fold every edge back</text>
                <text x="126" y="43">and glue the tabs inside.</text>
                <text x="126" y="142">Want a whole world like this one?</text>
                <text className={styles.address} x="126" y="153">{address}/commission</text>
                <text className={styles.small} x="126" y="180">Terrain by Exo. Not an official Minecraft product.</text>
            </svg>
        </div>,
        document.body,
    );
}
