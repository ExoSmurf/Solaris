import { shapes } from '../../config/kitchen.ts';
import { adaptRecipe } from './cook.ts';
import { recipes } from './recipes.ts';
import { peekWorld } from './worldCode.ts';

/** Words in the page of a world that the server changes for every code. */
export const worldWords = { code: 'WORLD_CODE', title: 'WORLD_TITLE', description: 'WORLD_DESCRIPTION' };

/**
 * Title and description of the link to a world, read from its code without making the world. Gives null when it is not a world.
 */
export function describeCode(code: string) {
    const about = peekWorld(code);
    if (!about) return null;
    const { shape, recipe, isSimple } = about;
    return {
        isSimple,
        title: recipes[recipe] ? adaptRecipe(recipes[recipe], shape).recipe.name : `A sketch on ${shapes[shape].name}`,
        description: isSimple
            ? 'Warning: this picture is simplified, because the world has too many changes for a link. Send a screenshot from the kitchen too.'
            : 'A rough world from the terrain kitchen. Open it to look around in 3D.',
    };
}
