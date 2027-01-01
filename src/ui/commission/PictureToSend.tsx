import { useState } from 'react';
import { copyPicture } from '../../lib/clipboard.ts';
import { fileName } from '../../lib/orderedWorld.ts';
import type { OrderedWorld } from '../../lib/orderedWorld.ts';
import styles from './Commission.module.css';

/** The picture of the cooked world with its own buttons, because the clipboard holds only one thing at a time. */
export function PictureToSend({ world }: { world: OrderedWorld }) {
    const [status, setStatus] = useState(world.link.isExact ? 'Send it after the brief' : 'Your world has too many changes for a link, so the link shows a simplified one. Send this picture too.');

    return (
        <div className={styles.picture}>
            <img src={world.url} alt={`${world.name}, cooked in the kitchen`} />
            <div>
                <p role="status">{status}</p>
                <button className="btn" onClick={async () => setStatus((await copyPicture(world.picture)) ? 'Picture copied' : 'Could not copy. Save it instead')}>Copy picture</button>
                <a className="btn" href={world.url} download={fileName(world.name)} onClick={() => setStatus('Picture saved')}>Save picture</a>
            </div>
        </div>
    );
}
