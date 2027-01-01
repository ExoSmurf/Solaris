import { useCallback, useState } from 'react';
import { useReferences } from '../../hooks/useReferences.ts';
import { rendersOf } from '../../lib/renders.ts';
import type { Render } from '../../lib/renders.ts';
import { Commission } from '../commission/Commission.tsx';
import { closeTopDialog, openDialogWithHistory } from '../dialog/dialogHistory.ts';
import { RenderViewer } from '../viewer/RenderViewer.tsx';
import { linkedWorldCode } from '../navigation/address.ts';
import { ClientReviews } from './ClientReviews.tsx';
import styles from './MobilePage.module.css';
import { UnmappedWorlds } from './UnmappedWorlds.tsx';
import { usePhoneAddress } from './usePhoneAddress.ts';
import { WorldSection } from './WorldSection.tsx';
import { cover, mappedWorlds } from './worlds.ts';

const VIEWER_ID = 'phoneViewer';
const renderTotal = mappedWorlds.reduce((sum, { renders }) => sum + renders.length, 0);

export function MobilePage() {
    const [worldCode] = useState(linkedWorldCode);
    const [shown, setShown] = useState<{ renders: Render[]; index: number } | null>(null);
    const { references, removeReference, toggleReference } = useReferences();

    const openRender = useCallback((bodyId: string, index: number) => {
        setShown({ renders: rendersOf(bodyId), index });
        openDialogWithHistory(VIEWER_ID);
    }, []);
    usePhoneAddress(openRender);

    const openCommission = () => openDialogWithHistory('commissionDialog');

    return (
        <>
            <div className={styles.page}>
                <header className={styles.hero}>
                    <img src={cover} alt="" fetchPriority="high" />
                    <h1>SOLARIS</h1>
                    <p className={styles.tagline}>Exo - Minecraft terrain &amp; renders</p>
                    <p className={styles.count}>{renderTotal} renders from {mappedWorlds.length} worlds</p>
                </header>
                <main>
                    {worldCode && (
                        <section className={styles.linked}>
                            <h2>A world from the kitchen</h2>
                            <img src={`/world/${worldCode}/picture.png`} alt="The cooked world" width={1200} height={630} />
                            <p>Open this link on a computer to look around it in 3D.</p>
                        </section>
                    )}
                    {mappedWorlds.map((world) => (
                        <WorldSection key={world.id} world={world} onOpen={(index) => openRender(world.id, index)} />
                    ))}
                    <UnmappedWorlds />
                    <ClientReviews />
                </main>
                <footer className={styles.footer}>
                    <p>The 3D solar system runs on a larger screen.</p>
                    <p>Not an official Minecraft product.</p>
                </footer>
            </div>

            <div className={styles.action}>
                <button className="btn btn-main" onClick={openCommission}>Commission a world{references.length > 0 && ` (${references.length})`}</button>
            </div>

            <RenderViewer
                id={VIEWER_ID}
                renders={shown?.renders ?? []}
                index={shown?.index ?? null}
                preloadsAll={false}
                onIndex={(index) => setShown((current) => current && { ...current, index })}
                references={references}
                onLike={toggleReference}
                onCommission={openCommission}
                onClose={() => setShown(null)}
            />
            <Commission
                references={references}
                onRemoveReference={removeReference}
                onAddReference={closeTopDialog}
            />
        </>
    );
}
