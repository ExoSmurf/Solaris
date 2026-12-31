import { useState } from 'react';
import { copyPicture, copyText } from '../../lib/clipboard.ts';
import { fileName } from '../../lib/orderedWorld.ts';
import type { OrderedWorld } from '../../lib/orderedWorld.ts';
import styles from './Commission.module.css';

/** The picture of the cooked world with its own buttons, because the clipboard holds only one thing at a time. */
export function PictureToSend({ world, brief }: { world: OrderedWorld; brief: string }) {
    const [status, setStatus] = useState('Send it after the brief');

    return (
        <div className={styles.picture}>
            <img src={world.url} alt={`${world.name}, cooked in the kitchen`} />
            <div>
                <p role="status">{status}</p>
                <button className="btn" onClick={async () => setStatus((await copyPicture(world.picture)) ? 'Picture copied' : 'Could not copy. Save it instead')}>Copy picture</button>
                <a className="btn" href={world.url} download={fileName(world.name)} onClick={() => setStatus('Picture saved')}>Save picture</a>
                <button className={`link ${styles.again}`} onClick={async () => setStatus((await copyText(brief)) ? 'Brief copied' : 'Could not copy. Go back and copy it by hand')}>Copy brief again</button>
            </div>
        </div>
    );
}
