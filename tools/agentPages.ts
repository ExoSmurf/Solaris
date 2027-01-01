import type { Plugin } from 'vite';
import { briefTemplate, discord } from '../src/config/commission.ts';
import { bodyInfo } from '../src/config/info.ts';
import { reviewGroups } from '../src/config/reviews.ts';
import { siteUrl } from '../src/config/site.ts';
import { highResUrl } from '../src/lib/images.ts';
import { rendersOf } from '../src/lib/renders.ts';
import { placeCards } from './cards.ts';

const INDEX = 'llms.txt';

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

> Commissions are open, with about 300 done so far. The price is agreed on Discord.

Page: ${link('commission')}

## How to order

1. Write a brief. Fill in what is known and skip the rest.
2. Open a ticket on the [Discord server](${discord.server}) in #ticket-creation, or write to ${discord.nick}.
3. Agree on the scope, the price and the deadline. Nothing is built before that.
4. See a preview and ask for changes.
5. Get the world files or renders.

## Brief

\`\`\`
${briefTemplate}
\`\`\`

A world that is hard to describe can be cooked as a rough sketch in the [terrain kitchen](${link('commission?kitchen')}). It needs a computer with a mouse.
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
