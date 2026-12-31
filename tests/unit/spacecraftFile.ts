import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { spacecraftModel } from '../../src/config/surveys.ts';

const text = readFileSync(`public${spacecraftModel}`, 'utf8');

/** Node has no such event, and without it the loader waits forever. */
globalThis.ProgressEvent ??= Event as unknown as typeof ProgressEvent;

/** The real file with satellites, stations and ships. */
export const loadSpacecraftFile = async () => (await new GLTFLoader().parseAsync(text, '')).scene;
