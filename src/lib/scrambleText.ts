export type Scrambler = ReturnType<typeof createScrambler>;

interface Clock {
    now?: () => number;
    requestFrame?: (callback: () => void) => number;
    cancelFrame?: (id: number) => void;
}

interface Run {
    node: Text;
    wrapper: HTMLSpanElement;
    chars: HTMLSpanElement[];
}

interface Running {
    runs: Run[];
    flows: HTMLSpanElement[];
    frameId: number | null;
}

const GALACTIC: Record<string, string> = {
    a: 'ᔑ', b: 'ʖ', c: 'ᓵ', d: '↸', e: 'ᒷ', f: '⎓', g: '⊣', h: '⍑', i: '╎', j: '⋮', k: 'ꖌ', l: 'ꖎ', m: 'ᒲ',
    n: 'リ', o: '𝙹', p: '!¡', q: 'ᑑ', r: '∷', s: 'ᓭ', t: 'ℸ', u: '⚍', v: '⍊', w: '∴', x: '/', y: '||', z: '⨅',
};
const DIGIT_GLYPHS = ['⍑', 'ᓵ', 'ꖌ', '⊣', '∷', 'ᒲ', 'ᑑ', '⍊', '⨅', '↸'];
const ORDER_RANDOMNESS = 0.4;
const CHAR_CLASS = 'scramble-char';
const SCRAMBLED_CLASS = 'scrambled';
const FLOW_CLASS = 'scramble-flow';

/**
 * Changes one character into its counterpart in the script of the enchanting table (Standard Galactic Alphabet).
 * Letters and digits are changed; spaces, punctuation and other characters stay unchanged.
 * @param char - a single character
 * @returns the character (or a short string) in the galactic script
 */
export function toGalactic(char: string) {
    const lower = char.toLowerCase();
    if (GALACTIC[lower]) return GALACTIC[lower];
    if (char >= '0' && char <= '9') return DIGIT_GLYPHS[Number(char)];
    return char;
}

/**
 * Deterministic number from 0..1 for the given number (the same input always gives the same result).
 * @param n - any integer
 * @returns a value 0..1
 */
function noise01(n: number) {
    const s = Math.sin(n * 78.233 + 1.7) * 43758.5453;
    return s - Math.floor(s);
}

/**
 * Order in which the characters are revealed: more or less from left to right, with a random spread.
 * @param length - number of characters
 * @returns a permutation of the indexes 0..length-1
 */
export function revealOrder(length: number) {
    const indices = Array.from({ length }, (_, i) => i);
    const weight = (i: number) => (1 - ORDER_RANDOMNESS) * (i / Math.max(length, 1)) + ORDER_RANDOMNESS * noise01(i);
    return indices.sort((a, b) => weight(a) - weight(b));
}

/**
 * How many characters are already revealed at the given progress.
 * @param progress - progress of the reveal 0..1 (clamped)
 * @param length - number of characters to reveal
 * @returns number of revealed characters 0..length
 */
export function revealCount(progress: number, length: number) {
    const clamped = Math.min(Math.max(progress, 0), 1);
    return Math.floor(clamped * length);
}

/**
 * Changes a text node into a row of spans: every character to be scrambled gets its own span
 * with the original letter (it sets the layout) and the galactic character in `data-glyph` (drawn over it by CSS).
 * Spaces and punctuation stay as plain text, so line breaks do not change.
 * @param node - the text node to replace
 * @returns the container put in place of the node, and the character spans
 */
function wrapTextNode(node: Text) {
    const document = node.ownerDocument;
    const wrapper = document.createElement('span');
    wrapper.className = 'scramble-run';
    const chars: HTMLSpanElement[] = [];
    let plain = '';

    const flushPlain = () => {
        if (!plain) return;
        wrapper.append(plain);
        plain = '';
    };

    for (const char of Array.from(node.data)) {
        const glyph = toGalactic(char);
        if (glyph === char) {
            plain += char;
            continue;
        }
        flushPlain();
        const span = document.createElement('span');
        span.className = `${CHAR_CLASS} ${SCRAMBLED_CLASS}`;
        span.dataset.glyph = glyph;
        span.textContent = char;
        wrapper.append(span);
        chars.push(span);
    }
    flushPlain();
    node.replaceWith(wrapper);
    return { wrapper, chars };
}

/**
 * Whether the element lays out its children as separate flex/grid items (then every added span would be a separate item of the row).
 */
function isFlexOrGrid(element: HTMLElement) {
    const display = element.ownerDocument.defaultView!.getComputedStyle(element).display;
    return display.includes('flex') || display.includes('grid');
}

/**
 * Puts the whole content of a flex/grid container into one block span. It recreates the anonymous block
 * that the browser makes itself around the run "text, <br>, text", so <br> still breaks the line.
 * @param parent - a flex/grid container with text
 * @returns the inserted span (to unwrap later)
 */
function wrapFlowContent(parent: HTMLElement) {
    const flow = parent.ownerDocument.createElement('span');
    flow.className = FLOW_CLASS;
    while (parent.firstChild) flow.append(parent.firstChild);
    parent.append(flow);
    return flow;
}

/**
 * Creates an animation that "deciphers" the text of the given elements without moving the page layout:
 * the original letters stay in place (invisible), and the galactic characters are drawn over them.
 * A new call stops the previous one and restores its text at once.
 * @param clock
 *   clock and frame scheduling; by default performance.now and requestAnimationFrame
 */
export function createScrambler({
    now = () => performance.now(),
    requestFrame = (callback) => requestAnimationFrame(callback),
    cancelFrame = (id) => cancelAnimationFrame(id),
}: Clock = {}) {
    let running: Running | null = null;

    function finish() {
        if (!running) return;
        cancelFrame(running.frameId!);
        for (const { wrapper, node } of running.runs) {
            if (wrapper.isConnected) wrapper.replaceWith(node);
        }
        for (const flow of running.flows) {
            if (flow.isConnected) flow.replaceWith(...flow.childNodes);
        }
        running = null;
    }

    function collectTextNodes(elements: HTMLElement[]) {
        const nodes: Text[] = [];
        for (const element of elements) {
            const walker = element.ownerDocument.createTreeWalker(element, NodeFilter.SHOW_TEXT);
            for (let node = walker.nextNode(); node; node = walker.nextNode()) {
                if ((node as Text).data.trim()) nodes.push(node as Text);
            }
        }
        return nodes;
    }

    return {
        /**
         * Shows the text of the elements scrambled and deciphers it over `durationSeconds`.
         * @param elements - elements with text (e.g. the panel with planet information)
         * @param durationSeconds - time of the deciphering in seconds
         * @param delaySeconds - how long the text stays fully scrambled before the deciphering starts
         */
        reveal(elements: HTMLElement[], durationSeconds: number, delaySeconds = 0) {
            finish();
            const nodes = collectTextNodes(elements);
            const flexParents = [...new Set(nodes.map((node) => node.parentElement!))].filter(isFlexOrGrid);
            const flows = flexParents.map(wrapFlowContent);
            const runs = nodes.map((node) => ({ node, ...wrapTextNode(node) }));
            const chars = runs.flatMap((run) => run.chars);
            if (chars.length === 0) {
                running = { runs, flows, frameId: null };
                finish();
                return;
            }
            const order = revealOrder(chars.length);
            const start = now() + delaySeconds * 1000;
            let revealed = 0;
            running = { runs, flows, frameId: null };

            const tick = () => {
                const elapsed = Math.max(now() - start, 0);
                const progress = durationSeconds > 0 ? elapsed / (durationSeconds * 1000) : 1;
                if (progress >= 1) {
                    finish();
                    return;
                }
                const target = revealCount(progress, chars.length);
                for (; revealed < target; revealed++) chars[order[revealed]].classList.remove(SCRAMBLED_CLASS);
                running!.frameId = requestFrame(tick);
            };
            tick();
        },

        /**
         * Stops the animation and restores the original text at once.
         */
        cancel: finish,
    };
}
