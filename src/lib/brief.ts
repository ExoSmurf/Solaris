import { briefLabels, coloredBrief } from '../config/commission.ts';
import { renderName } from './renders.ts';
import type { Render } from './renders.ts';

/** Longest message that Discord takes without Nitro. */
const LONGEST_MESSAGE = 2000;
const NAME_WIDTH = 10;

/** Colors of Discord: the heading and the names of the lines in every group. The groups differ also in lightness. */
const COLORS: Record<string, { heading: string; name: string }> = {
    reference: { heading: '1;37;45', name: '1;35' },
    sketch: { heading: '1;37;44', name: '1;36' },
    details: { heading: '1;30;47', name: '1;34' },
};
const paint = (color: string, text: string) => `\u001b[${color}m${text}\u001b[0m`;
/** What a colored brief leaves out when the message would be too long: first the colors of the names, then also the links to the renders. */
const SAVINGS = [{}, { hasPlainNames: true }, { hasPlainNames: true, hasNoLinks: true }] as { hasPlainNames?: boolean; hasNoLinks?: boolean }[];

/** Finds the label at the beginning of a line of the brief, with the name of its group. Both are empty when there is none. */
export function findLabel(line: string) {
    for (const [group, labels] of Object.entries(briefLabels)) {
        const label = labels.find((text) => line.startsWith(text));
        if (label) return { group, label };
    }
    return { group: '', label: '' };
}

/** Makes the labels bold on Discord, so they stand out from the words of the client. */
export function boldLabels(text: string) {
    return text.split('\n').map((line) => {
        const { label } = findLabel(line);
        return label ? `**${label}**${line.slice(label.length)}` : line;
    }).join('\n');
}

/** Address that opens the render on the page. */
const linkTo = (render: Render) => `${location.origin}/${render.address}`;

/** Turns the names of the chosen renders in their lines into links. */
function linkReferences(brief: string, references: Render[]) {
    return references.reduce((text, render) => text.replace(`Reference: ${renderName(render)}`, `Reference: [${renderName(render)}](${linkTo(render)})`), brief);
}

/**
 * The brief as a colored block for Discord. Links do not work inside of it, so they stand under it, and Discord shows their cards.
 * Without any answer the questions stand there too, because a block is hard to fill in.
 * Gives null when there is nothing to show in the block
 * @param saving - what to leave out, so the message is shorter
 * @param brief - with full links to the world, but only the names of the renders
 */
function colorBrief(brief: string, references: Render[], { hasPlainNames = false, hasNoLinks = false }: (typeof SAVINGS)[number]) {
    const block: string[] = [];
    const links = references
        .filter((render) => brief.includes(`Reference: ${renderName(render)}`))
        .map((render) => `[${render.planet} ${render.number}/${render.total}](${linkTo(render)})`);
    const under = links.length && !hasNoLinks ? [`**References:** ${links.join(', ')}`] : [];
    let lastGroup = '';
    const questions: string[] = [];
    let hasAnswer = false;

    for (const line of brief.replaceAll('\u001b', '').replaceAll('```', "'''").split('\n')) {
        const { group, label } = findLabel(line);
        const answer = line.slice(label.length).trim();
        if (!answer) {
            if (label) questions.push(`**${label}**`);
            continue;
        }
        if (label.startsWith('In 3D')) {
            under.push(`**${label}** ${answer}`);
            continue;
        }
        if (!group || group === 'details') hasAnswer = true;
        if (group && group !== lastGroup) {
            if (block.length) block.push('');
            block.push(paint(COLORS[group].heading, ` ${coloredBrief.headings[group]} `));
            lastGroup = group;
        }
        const name = coloredBrief.names[label] ?? label.replace(':', '');
        const column = name.padEnd(NAME_WIDTH);
        block.push(group ? `${hasPlainNames ? column : paint(COLORS[group].name, column)}${answer}` : line);
    }

    if (!hasAnswer) under.push('', ...questions);
    const message = [`\`\`\`ansi\n${block.join('\n')}\n\`\`\``, ...under].join('\n');
    return block.length ? message : null;
}

/**
 * The whole brief as it goes to Discord: a colored block when there is anything in it. Only when the block alone makes the message too long, the same lines have bold labels.
 * @param brief - with full links to the world, but only the names of the renders
 */
export function readyBrief(brief: string, references: Render[]) {
    const colored = SAVINGS.map((saving) => colorBrief(brief, references, saving));
    const plain = [boldLabels(linkReferences(brief, references)), boldLabels(brief)];
    return [...colored, ...plain].find((message) => message && message.length <= LONGEST_MESSAGE) ?? colored[0] ?? plain[1];
}
