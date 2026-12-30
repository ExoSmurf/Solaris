import { unmappedWorlds } from './worlds.ts';
import styles from './UnmappedWorlds.module.css';

export function UnmappedWorlds() {
    if (unmappedWorlds.length === 0) return null;

    return (
        <section className={styles.card} aria-labelledby="unmappedTitle">
            <h2 id="unmappedTitle">Not mapped yet</h2>
            <p>No renders yet. Got an idea for one?</p>
            <ul>
                {unmappedWorlds.map(({ id, name, preview }) => (
                    <li key={id} id={id}>
                        <img src={preview} alt="" loading="lazy" />
                        {name}
                    </li>
                ))}
            </ul>
        </section>
    );
}
