import { useEffect, useState } from 'react';
import { highResUrl } from '../lib/images.ts';

/**
 * Address of the image to show: the normal version first, then the high resolution one as soon as it loads.
 */
export function useHighResImage(src: string) {
    const highRes = highResUrl(src);
    const [loaded, setLoaded] = useState('');

    useEffect(() => {
        const image = new Image();
        image.onload = () => setLoaded(highRes);
        image.src = highRes;
        return () => {
            image.onload = null;
        };
    }, [highRes]);

    return loaded === highRes ? highRes : src;
}
