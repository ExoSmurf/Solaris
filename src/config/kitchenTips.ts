export type Lesson = 'shape' | 'pour' | 'kinds' | 'turn' | 'tools' | 'serve';

/** What the guide explains, one thing after another. A thing that the visitor has already done is never explained. */
export const lessons: { id: Lesson; text: string; at: string }[] = [
    { id: 'shape', text: 'Hi, I am Exo. Pick a shape for your world.', at: '[data-lesson=shape]' },
    { id: 'pour', text: 'Pick a block and hold the mouse over the plate.', at: '[data-lesson=jars]' },
    { id: 'kinds', text: 'Right-click a block. There are more kinds inside.', at: '[data-lesson=jars]' },
    { id: 'turn', text: 'Drag with the right button to look around.', at: '[data-lesson=title]' },
    { id: 'tools', text: 'Raise and Dig change the shape. Ctrl+Z takes back a mistake.', at: '[data-tool=raise]' },
    { id: 'serve', text: 'Happy with it? Press Serve.', at: '[data-lesson=serve]' },
];
