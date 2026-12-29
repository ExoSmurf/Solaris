import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const html = readFileSync('index.html', 'utf8');
const app = readFileSync('src/app.tsx', 'utf8');
const mountIds = [...app.matchAll(/^mount\('([^']+)'/gm)].map((match) => match[1]);

it.each(mountIds)('index.html has exactly one element for mount(\'%s\')', (id) => {
    expect(html.split(`id="${id}"`)).toHaveLength(2);
});
