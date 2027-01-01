export type Lesson = 'shape' | 'pour' | 'kinds' | 'turn' | 'tools' | 'serve';

/** What the guide explains, one thing after another. A thing that the visitor has already done is never explained. `onTouch` is for screens without a mouse. */
export const lessons: { id: Lesson; text: string; onTouch?: string; at: string }[] = [
    { id: 'shape', text: 'Hi, I am Exo. Pick a shape for your world.', at: '[data-lesson=shape]' },
    { id: 'pour', text: 'Pick a block and hold the mouse over the plate.', onTouch: 'Pick a block and hold a finger on the plate.', at: '[data-lesson=jars]' },
    { id: 'kinds', text: 'Press the dots next to a block for more kinds.', at: '[data-lesson=jars]' },
    { id: 'turn', text: 'Drag with the right button to look around.', onTouch: 'Turn the plate with two fingers.', at: '[data-lesson=title]' },
    { id: 'tools', text: 'Raise and Dig change the shape. Ctrl+Z takes back a mistake.', onTouch: 'Raise and Dig change the shape. Undo takes back a mistake.', at: '[data-tool=raise]' },
    { id: 'serve', text: 'Happy with it? Press Serve.', at: '[data-lesson=serve]' },
];
