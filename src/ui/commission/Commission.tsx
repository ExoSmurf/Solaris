import { useEffect, useRef, useState } from 'react';
import { briefTemplate, discord } from '../../config/commission.ts';
import { reviews } from '../../config/reviews.ts';
import { copyText } from '../../lib/clipboard.ts';
import { memorize, recall } from '../../lib/memory.ts';
import { describeWorld } from '../../lib/orderedWorld.ts';
import type { OrderedWorld } from '../../lib/orderedWorld.ts';
import type { Render } from '../../lib/renders.ts';
import { Dialog } from '../dialog/Dialog.tsx';
import { closeTopDialog } from '../dialog/dialogHistory.ts';
import { useDialogOpen } from '../dialog/useDialogOpen.ts';
import { TopBar } from '../navigation/TopBar.tsx';
import styles from './Commission.module.css';
import { CookedRow } from './CookedRow.tsx';
import { PictureToSend } from './PictureToSend.tsx';
import { ReviewStrip } from './ReviewStrip.tsx';

const MEMORY_KEY = 'solaris-brief';
const NEXT_LABELS = ['Copy and continue', 'Next', 'Done'];

interface Props {
    /** Renders that the client wants something similar to. */
    references: Render[];
    onRemoveReference: (render: Render) => void;
    /** Goes to the other renders to choose one more. */
    onAddReference: () => void;
    /** World that the client cooked in the kitchen. */
    world?: OrderedWorld | null;
    onRemoveWorld?: () => void;
    /** Opens the kitchen. Without it the window does not offer it. */
    onOpenKitchen?: () => Promise<void>;
    /** Leaves room for the city: the window stands at the side and does not darken the page. */
    isBeside?: boolean;
    onStepChange?: (step: number) => void;
}

const nameOf = ({ planet, number, total }: Render) => `${planet}, render ${number} of ${total}`;

/** Puts the note at the top of the brief in place of the old one. What the client wrote stays as it is. */
function replaceNote(brief: string, old: string, next: string) {
    const own = old ? brief.replace(`${old}\n`, '') : brief;
    return next ? `${next}\n${own}` : own;
}

export function Commission({ references, onRemoveReference, onAddReference, world = null, onRemoveWorld = () => {}, onOpenKitchen, isBeside = false, onStepChange }: Props) {
    const [step, setStep] = useState(0);
    const [brief, setBrief] = useState(() => recall(MEMORY_KEY) || briefTemplate);
    const [briefCopied, setBriefCopied] = useState(false);
    const [nickLabel, setNickLabel] = useState('Copy nick');
    const isOpen = useDialogOpen('commissionDialog');
    const heading = useRef<HTMLHeadingElement>(null);
    const note = [...references.map((render) => `Reference: ${nameOf(render)}`), world && describeWorld(world)].filter(Boolean).join('\n');
    const [writtenNote, setWrittenNote] = useState('');

    if (note !== writtenNote) {
        setWrittenNote(note);
        setBrief(replaceNote(brief, writtenNote, note));
    }

    useEffect(() => memorize(MEMORY_KEY, replaceNote(brief, writtenNote, '')), [brief, writtenNote]);

    useEffect(() => onStepChange?.(step), [step, onStepChange]);

    useEffect(() => {
        if (heading.current?.closest('dialog')?.open) heading.current.focus();
    }, [step]);

    async function goNext() {
        if (step === 0) setBriefCopied(await copyText(brief));
        if (step === 2) closeTopDialog();
        else setStep(step + 1);
    }

    async function copyNick() {
        setNickLabel((await copyText(discord.nick)) ? 'Nick copied' : 'Copy by hand');
    }

    function reset() {
        setStep(0);
        setNickLabel('Copy nick');
    }

    return (
        <Dialog id="commissionDialog" label="Commission a world" className={isBeside ? `${styles.dialog} ${styles.beside}` : styles.dialog} onClose={reset}>
            {isBeside && isOpen && <TopBar isOverDialog />}
            <header className={styles.header}>
                <ol className={styles.progress} aria-label="Steps">
                    {NEXT_LABELS.map((label, i) => (
                        <li key={label} className={i < step ? styles.done : ''} aria-current={i === step ? 'step' : undefined}>{i + 1}</li>
                    ))}
                </ol>
                <button className="btn" onClick={closeTopDialog}>Close</button>
            </header>

            {step === 0 && (
                <div className={styles.step}>
                    <h2 ref={heading} tabIndex={-1}>What do you need?</h2>
                    <p className={styles.lead}>Commissions are open. Price agreed on Discord.<br />Fill in what you know, skip the rest.</p>
                    {references.length > 0 && (
                        <div className={styles.liked}>
                            <ul>
                                {references.map((render) => (
                                    <li key={render.src}>
                                        <button aria-label={`Remove ${nameOf(render)}`} title={`Remove ${nameOf(render)}`} onClick={() => onRemoveReference(render)}>
                                            <img src={render.src} alt="" />
                                        </button>
                                    </li>
                                ))}
                            </ul>
                            <button className="link" onClick={onAddReference}>Add another</button>
                        </div>
                    )}
                    {onOpenKitchen && <CookedRow world={world} onOpen={onOpenKitchen} onRemove={onRemoveWorld} />}
                    <textarea aria-label="Brief" spellCheck={false} value={brief} onChange={(event) => setBrief(event.target.value)} />
                </div>
            )}

            {step === 1 && (
                <div className={styles.step}>
                    <h2 ref={heading} tabIndex={-1}>Send it on Discord</h2>
                    <p className={styles.lead}>
                        {briefCopied
                            ? 'Your brief is copied. Paste it in a new ticket.'
                            : 'Could not copy. Go back and copy the brief by hand.'}
                    </p>
                    {world && <PictureToSend world={world} brief={brief} />}
                    <ol className={styles.list}>
                        <li>Open #ticket-creation</li>
                        <li>React to the bot message</li>
                        <li>Paste your brief{world && ', then the picture'}</li>
                    </ol>
                    <a className={`btn btn-main ${styles.server}`} href={discord.server} target="_blank" rel="noreferrer">Open Discord server</a>
                    <div className={styles.direct}>
                        <p>Or DM me: <span>{discord.nick}</span></p>
                        <button className="btn" onClick={copyNick}><span role="status">{nickLabel}</span></button>
                    </div>
                </div>
            )}

            {step === 2 && (
                <div className={styles.step}>
                    <h2 ref={heading} tabIndex={-1}>What happens next</h2>
                    <p className={styles.lead}>Nothing is built before we agree on it.</p>
                    <ol className={styles.list}>
                        <li>We agree on scope, price and deadline</li>
                        <li>You see a preview and ask for changes</li>
                        <li>You get the world files or renders</li>
                    </ol>
                    <ReviewStrip reviews={reviews} />
                </div>
            )}

            <footer className={styles.footer}>
                {step > 0 && <button className="btn" onClick={() => setStep(step - 1)}>Back</button>}
                <button className={step === 1 ? 'btn' : 'btn btn-main'} onClick={goNext}>{NEXT_LABELS[step]}</button>
            </footer>
        </Dialog>
    );
}
