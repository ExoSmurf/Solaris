import type { ReactNode } from 'react';
import type { BodyInfo } from '../../config/info.ts';
import { planetFacts } from './planetFacts.ts';
import styles from './PlanetPanel.module.css';

export function Facts({ planet }: { planet: BodyInfo }) {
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

export function Story({ planet, children }: { planet: BodyInfo; children?: ReactNode }) {
    return (
        <div className={styles.story} tabIndex={0} role="region" aria-label={`Story of ${planet.name}`}>
            <p>{planet.text}</p>
            {children}
            <button className="link" onClick={() => window.print()}>Print it as a paper cube</button>
        </div>
    );
}
