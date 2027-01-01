/** What the city behind the window shows at every step of the commission. */
export const worldSteps = [
    { title: 'Sketch', text: 'Your idea, before anything is built' },
    { title: 'Shape', text: 'Only the form, easy to change' },
    { title: 'Finished terrain', text: 'Colors, trees, water and light' },
];

export const discord = {
    nick: '0x024_',
    server: 'https://discord.gg/ATgG96j2z6',
};

export const briefTemplate = `Purpose (server, map, video):
Size in blocks:
Terrain and biomes:
Minecraft version:
Deadline and budget:`;

/** Beginnings of the lines that the page writes in the brief. Every group has its own color, other than the words of the client. */
export const briefLabels = {
    reference: ['Reference:'],
    sketch: ['My sketch:', 'Shape:', 'Main blocks:', 'In 3D:', 'In 3D, simplified:'],
    details: briefTemplate.split('\n'),
};

/** Headings of the groups in the colored brief on Discord, and short names of its lines, so the answers stand in one column. */
export const coloredBrief = {
    headings: { reference: 'REFERENCES', sketch: 'MY SKETCH', details: 'DETAILS' } as Record<string, string>,
    names: {
        'Reference:': 'Like',
        'My sketch:': 'Name',
        'Main blocks:': 'Blocks',
        'Purpose (server, map, video):': 'Purpose',
        'Size in blocks:': 'Size',
        'Terrain and biomes:': 'Terrain',
        'Minecraft version:': 'Version',
        'Deadline and budget:': 'Deadline',
    } as Record<string, string>,
};

/** How many renders a client can choose as references. */
export const mostReferences = 3;
