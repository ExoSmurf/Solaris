import { useEffect, useRef, useState } from 'react';
import type { ClipboardEvent } from 'react';
import { briefTemplate, discord, mostReferences } from '../../config/commission.ts';
import { reviews } from '../../config/reviews.ts';
import { boldLabels, readyBrief } from '../../lib/brief.ts';
import { copyText } from '../../lib/clipboard.ts';
import { memorize, recall } from '../../lib/memory.ts';
import { briefToCopy, describeWorld } from '../../lib/orderedWorld.ts';
import type { OrderedWorld } from '../../lib/orderedWorld.ts';
import { renderName } from '../../lib/renders.ts';
import type { Render } from '../../lib/renders.ts';
import { Dialog } from '../dialog/Dialog.tsx';
import { closeTopDialog } from '../dialog/dialogHistory.ts';
import { useDialogOpen } from '../dialog/useDialogOpen.ts';
import { TopBar } from '../navigation/TopBar.tsx';
import { BriefField } from './BriefField.tsx';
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
    /** Whether the kitchen still holds a world that is not in the brief. */
    isPlateFull?: boolean;
    /** Says how to get to the kitchen when it cannot be opened yet. */
    kitchenNote?: string;
    /** Leaves room for the city: the window stands at the side and does not darken the page. */
    isBeside?: boolean;
    onStepChange?: (step: number) => void;
    /** Takes the visitor to the sky with the reviews. */
    onReviews?: () => void;
}

/** Puts the note at the top of the brief, over an empty line, in place of the old one. What the client wrote stays as it is. */
function replaceNote(brief: string, old: string, next: string) {
    const at = old ? brief.indexOf(`${old}\n`) : -1;
    const own = at < 0 ? brief : brief.slice(0, at) + brief.slice(at + old.length + 1).replace(/^\n/, '');
    return next ? `${next}\n\n${own}` : own;
}

/** The commission window: the brief, the way to Discord and what comes next. */
export function Commission({ references, onRemoveReference, onAddReference, world = null, onRemoveWorld = () => {}, onOpenKitchen, isPlateFull = false, kitchenNote, isBeside = false, onStepChange, onReviews = () => {} }: Props) {
    const [step, setStep] = useState(0);
    const [brief, setBrief] = useState(() => recall(MEMORY_KEY) || briefTemplate);
    const [briefCopied, setBriefCopied] = useState(false);
    const [status, setStatus] = useState('');
    const isOpen = useDialogOpen('commissionDialog');
    const heading = useRef<HTMLHeadingElement>(null);
    const note = [references.map((render) => `Reference: ${renderName(render)}`).join('\n'), world && describeWorld(world)].filter(Boolean).join('\n\n');
    const message = readyBrief(briefToCopy(brief, world), references);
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
        if (step === 0) setBriefCopied(await copyText(message));
        setStatus('');
        if (step === 2) closeTopDialog();
        else setStep(step + 1);
    }

    /** Copies the selected part of the brief as it goes to Discord, and the whole brief in colors. What is cut out may come back to the field, so it gets no bold labels. */
    function copySelected(event: ClipboardEvent<HTMLTextAreaElement>) {
        const { selectionStart: start, selectionEnd: end } = event.currentTarget;
        if (start === end) return;
        event.preventDefault();
        const selected = briefToCopy(brief, world, start, end);
        const isWhole = start === 0 && end === brief.length;
        const copied = isWhole ? message : boldLabels(selected);
        event.clipboardData.setData('text/plain', event.type === 'cut' ? selected : copied);
        if (event.type === 'cut') setBrief(brief.slice(0, start) + brief.slice(end));
    }

    async function copyNick() {
        setStatus((await copyText(discord.nick)) ? 'Nick copied' : 'Could not copy. Select it by hand');
    }

    async function copyAgain() {
        setStatus((await copyText(message)) ? 'Brief copied' : 'Could not copy. Go back and copy it by hand');
    }

    function reset() {
        setStep(0);
        setStatus('');
    }

    return (
        <Dialog id="commissionDialog" label="Commission a world" className={isBeside ? `${styles.dialog} ${styles.beside}` : styles.dialog} onClose={reset}>
            {isBeside && isOpen && <TopBar isOverDialog referenceCount={references.length} onReviews={onReviews} />}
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
                    <p className={styles.lead}>About 300 commissions done. Price on Discord.<br />Skip what you do not know, or just <a className="link" href={discord.server} target="_blank" rel="noreferrer">talk on Discord</a>.</p>
                    {references.length > 0 && (
                        <div className={styles.liked}>
                            <ul>
                                {references.map((render) => (
                                    <li key={render.src}>
                                        <button aria-label={`Remove ${renderName(render)}`} title={`Remove ${renderName(render)}`} onClick={() => onRemoveReference(render)}>
                                            <img src={render.src} alt="" />
                                        </button>
                                    </li>
                                ))}
                            </ul>
                            {references.length < mostReferences && <button className="link" onClick={onAddReference}>Add another</button>}
                        </div>
                    )}
                    {onOpenKitchen && <CookedRow world={world} isPlateFull={isPlateFull} onOpen={onOpenKitchen} onRemove={onRemoveWorld} />}
                    {kitchenNote && <p className={styles.kitchenNote}>{kitchenNote}</p>}
                    <BriefField aria-label="Brief" value={brief} note={note} isShown={isOpen} onChange={(event) => setBrief(event.target.value)} onCopy={copySelected} onCut={copySelected} />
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
                    {world && <PictureToSend world={world} />}
                    <ol className={styles.list}>
                        <li><a className="btn btn-main" href={discord.server} target="_blank" rel="noreferrer">Join the Discord server</a></li>
                        <li>Open #ticket-creation</li>
                        <li>React to the bot message</li>
                        <li>Paste your brief{world && ', then the picture'}</li>
                    </ol>
                    <button className={`link ${styles.again}`} onClick={copyAgain}>Copy brief again</button>
                    <div className={styles.direct}>
                        <p>Or DM me: <span>{discord.nick}</span></p>
                        <button className="btn" onClick={copyNick}>Copy nick</button>
                    </div>
                    <p className={styles.status} role="status">{status}</p>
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
