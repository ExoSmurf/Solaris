import { forcedError, supportsWebGL } from './app/support.ts';
import { showErrorScreen } from './ui/error/showErrorScreen.tsx';

if (forcedError() === 'webgl' || !supportsWebGL()) {
    showErrorScreen('webgl');
} else {
    import('./app.tsx').catch((error) => {
        console.error(error);
        showErrorScreen('load');
    });
}
