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
 * Gives null when there is nothing to show in the block, and when Discord would not take the message.
 * @param brief - with full links to the world, but only the names of the renders
 */
function colorBrief(brief: string, references: Render[]) {
    const block: string[] = [];
    const links = references
        .filter((render) => brief.includes(`Reference: ${renderName(render)}`))
        .map((render) => `[${render.planet} ${render.number}/${render.total}](${linkTo(render)})`);
    const under = links.length ? [`**References:** ${links.join(', ')}`] : [];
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
        block.push(group ? `${paint(COLORS[group].name, name.padEnd(NAME_WIDTH))}${answer}` : line);
    }

    if (!hasAnswer) under.push('', ...questions);
    const message = [`\`\`\`ansi\n${block.join('\n')}\n\`\`\``, ...under].join('\n');
    return block.length && message.length <= LONGEST_MESSAGE ? message : null;
}

/**
 * The whole brief as it goes to Discord: a colored block when that is possible, and otherwise the same lines with bold labels.
 * @param brief - with full links to the world, but only the names of the renders
 */
export function readyBrief(brief: string, references: Render[]) {
    const colored = colorBrief(brief, references);
    if (colored) return colored;
    const linked = boldLabels(linkReferences(brief, references));
    return linked.length <= LONGEST_MESSAGE ? linked : boldLabels(brief);
}
