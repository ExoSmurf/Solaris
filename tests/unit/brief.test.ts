/** @vitest-environment jsdom */
import { describe, expect, it } from 'vitest';
import { briefTemplate } from '../../src/config/commission.ts';
import { link } from '../../src/config/kitchen.ts';
import { readyBrief } from '../../src/lib/brief.ts';
import { rendersOf } from '../../src/lib/renders.ts';

const earth = rendersOf('earth')[2];
const venus = rendersOf('venus')[0];
const lines = 'Reference: Earth, render 3 of 8\nReference: Venus, render 1 of 5\n\n';
const answered = briefTemplate.replace('blocks:', 'blocks: 2000 x 2000');
const linkOf = ({ address }: typeof earth) => `${location.origin}/${address}`;

/** The message as Discord shows it, without the colors. */
const seen = (text: string) => text.split('\u001b').map((part, i) => (i ? part.replace(/^\[[\d;]*m/, '') : part)).join('');

describe('readyBrief', () => {
    it('puts the answers in a colored block, and the links to the renders under it', () => {
        const message = readyBrief(`${lines}${answered}`, [earth, venus]);
        expect(seen(message)).toBe([
            '```ansi',
            ' REFERENCES ',
            'Like      Earth, render 3 of 8',
            'Like      Venus, render 1 of 5',
            '',
            ' DETAILS ',
            'Size      2000 x 2000',
            '```',
            `**References:** [Earth 3/8](${linkOf(earth)}), [Venus 1/5](${linkOf(venus)})`,
        ].join('\n'));
        expect(message).toContain('\u001b[1;37;45m REFERENCES \u001b[0m');
    });

    it('keeps the link to the world under the block, because links do not work in it', () => {
        const world = 'My sketch: Cold mirror\nShape: Lake cliff\nIn 3D, simplified: [short...](https://page/world/long)\n\n';
        const message = seen(readyBrief(`${world}${answered}`, []));
        expect(message).toContain('Name      Cold mirror\nShape     Lake cliff\n');
        expect(message.split('```').at(-1)).toBe('\n**In 3D, simplified:** [short...](https://page/world/long)');
    });

    it('keeps every line that the client wrote, and nothing in it ends the block', () => {
        const message = seen(readyBrief(`${answered}\nLike this:\n\`\`\`big\`\`\` cave\u001b`, []));
        expect(message).toContain("2000 x 2000\nLike this:\n'''big''' cave\n```");
        expect(message.match(/```/g)).toHaveLength(2);
    });

    it('puts the questions without the block under it when there are no answers yet', () => {
        const message = seen(readyBrief(`${lines}${briefTemplate}`, [earth, venus]));
        expect(message).toContain('Like      Earth, render 3 of 8\nLike      Venus, render 1 of 5\n```');
        expect(message.split('```').at(-1)).toBe([
            `\n**References:** [Earth 3/8](${linkOf(earth)}), [Venus 1/5](${linkOf(venus)})`,
            '',
            ...briefTemplate.split('\n').map((label) => `**${label}**`),
        ].join('\n'));
    });

    it('sends only the questions with bold labels when the brief is empty', () => {
        expect(readyBrief(briefTemplate, [])).toBe(briefTemplate.split('\n').map((label) => `**${label}**`).join('\n'));
    });

    it('stays colored with a full world, renders and one short answer', () => {
        const world = `My sketch: Roof of the world\nShape: Highlands\nMain blocks: meadow 39%, forest floor 16%, savanna 14%, gravel 11%, snow 5%\nIn 3D, simplified: [exo-terrain.xyz/world/KA3TyxKR...](https://exo-terrain.xyz/world/${'x'.repeat(link.longest)})\n\n`;
        const message = readyBrief(`${lines}${world}${briefTemplate.replace('blocks:', 'blocks: 1')}`, [earth, venus]);
        expect(message).toContain('```ansi');
        expect(message.length).toBeLessThanOrEqual(2000);
    });

    it('leaves out the colors and the links when Discord would not take the message', () => {
        const long = (length: number) => readyBrief(`${lines}${answered}\n${'a'.repeat(length)}`, [earth, venus]);
        expect(long(1500)).toContain('```ansi');
        expect(long(1750)).toContain('```ansi');
        expect(long(1750)).not.toContain(linkOf(earth));
        expect(long(2500)).toContain('```ansi');
    });

    it('forgets the link of a render whose line the client deleted', () => {
        expect(readyBrief(answered, [earth])).not.toContain('References');
    });
});
