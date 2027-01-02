import type { Plugin } from 'vite';
import { briefTemplate, discord } from '../src/config/commission.ts';
import { bodyInfo } from '../src/config/info.ts';
import { reviewGroups } from '../src/config/reviews.ts';
import { siteUrl } from '../src/config/site.ts';
import { highResUrl } from '../src/lib/images.ts';
import { rendersOf } from '../src/lib/renders.ts';
import { placeCards } from './cards.ts';

const INDEX = 'llms.txt';

/** A piece of shared text: a plain string, or a link with its own words. */
export type TextPart = string | { text: string; href: string };

/** First line of the commission page, shared by the Markdown page and the page without JavaScript. */
export const commissionIntro = 'Commissions are open, with about 300 done so far. The price is agreed on Discord.';

/** Steps of ordering a commission, shared by the Markdown page and the page without JavaScript. */
export const commissionSteps: TextPart[][] = [
    ['Write a brief. Fill in what is known and skip the rest.'],
    ['Open a ticket on the ', { text: 'Discord server', href: discord.server }, ` in #ticket-creation, or write to ${discord.nick}.`],
    ['Agree on the scope, the price and the deadline. Nothing is built before that.'],
    ['See a preview and ask for changes.'],
    ['Get the world files or renders.'],
];

/** Mention of the terrain kitchen, shared by the Markdown page and the page without JavaScript. */
export const kitchenNote: TextPart[] = [
    'A world that is hard to describe can be cooked as a rough sketch in the ',
    { text: 'terrain kitchen', href: 'commission?kitchen' },
    '. It needs a computer with a mouse.',
];

/**
 * Renders one shared piece of text as Markdown links.
 */
export function textPartsToMarkdown(parts: TextPart[], absolute: (path: string) => string) {
    return parts.map((part) => (
        typeof part === 'string' ? part : `[${part.text}](${/^https?:/.test(part.href) ? part.href : absolute(part.href)})`
    )).join('');
}

/**
 * The site as Markdown, for AI agents, so they do not have to read the 3D page: an index and one file for each subject.
 * @returns text of every file, by its name
 */
export function agentPages(url: string): Record<string, string> {
    const link = (path: string) => new URL(path, url).href;
    const mapped = Object.keys(bodyInfo).filter((id) => bodyInfo[id].images?.length);
    const cardOf = (path: string) => placeCards.find((card) => card.path === path)!;

    const planets = Object.fromEntries(mapped.map((id) => [`${id}.md`, `# ${bodyInfo[id].name}

> ${cardOf(id).description}

A world by Exo, a Minecraft terrain and render artist. Page: ${link(id)}

## Renders

${rendersOf(id).map(({ src, description }) => `- [${description}](${link(highResUrl(src))})`).join('\n')}
`]));

    const reviews = `# Reviews of Exo

> Real reviews from clients, quoted word for word. Page: ${link('reviews')}

${reviewGroups.map((group) => `## ${group.title}\n\n${group.reviews.map(({ quote, author, year }) => `- "${quote}" - ${author}, ${year}`).join('\n')}`).join('\n\n')}
`;

    const commission = `# Commission a world from Exo

> ${commissionIntro}

Page: ${link('commission')}

## How to order

${commissionSteps.map((step, number) => `${number + 1}. ${textPartsToMarkdown(step, link)}`).join('\n')}

## Brief

\`\`\`
${briefTemplate}
\`\`\`

${textPartsToMarkdown(kitchenNote, link)}
`;

    const index = `# Solaris: portfolio of Exo

> Exo is a Minecraft terrain and render artist. The page is a 3D solar system in which every planet is a world. These files say the same without 3D.

## Worlds

${mapped.map((id) => `- [${bodyInfo[id].name}](${link(`${id}.md`)}): ${cardOf(id).description}`).join('\n')}

## Working together

- [Commission a world](${link('commission.md')}): how to order, and what to write in the brief
- [Reviews](${link('reviews.md')}): what clients say
`;

    return { [INDEX]: index, 'commission.md': commission, 'reviews.md': reviews, ...planets };
}

/**
 * Vite plugin: adds the pages for AI agents to the build, and a link to them in every page.
 */
export function agentPagesPlugin(): Plugin {
    return {
        name: 'solaris-agent-pages',
        transformIndexHtml: () => [
            { tag: 'link', attrs: { rel: 'alternate', type: 'text/markdown', title: 'This site as Markdown', href: `/${INDEX}` }, injectTo: 'head' },
            { tag: 'link', attrs: { rel: 'author', href: '/humans.txt' }, injectTo: 'head' },
        ],
        generateBundle() {
            if (!siteUrl) return;
            for (const [fileName, source] of Object.entries(agentPages(siteUrl))) this.emitFile({ type: 'asset', fileName, source });
        },
    };
}
