import { mapCells, MAP_COLUMNS, MAP_ROWS } from './surveyCells.ts';
import styles from './SurveyMap.module.css';

interface Props {
    colors: string[];
    /** Mapped part, from 0 to 1. */
    mapped: number;
}

export function SurveyMap({ colors, mapped }: Props) {
    return (
        <svg className={styles.map} viewBox={`0 0 ${MAP_COLUMNS} ${MAP_ROWS}`} aria-hidden="true">
            {mapCells.map(({ x, y, tone, lostBelow }) => (
                <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={colors[tone]} opacity={mapped > lostBelow ? 1 : 0} />
            ))}
        </svg>
    );
}
