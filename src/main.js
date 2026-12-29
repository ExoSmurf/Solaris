import { forcedError, supportsWebGL } from './app/support.js';
import { showErrorScreen } from './ui/error/showErrorScreen.tsx';

const forced = forcedError();
if (forced === 'webgl' || (!forced && !supportsWebGL())) {
    showErrorScreen('webgl');
} else {
    import('./app.tsx').catch((error) => {
        console.error(error);
        showErrorScreen('load');
    });
}
