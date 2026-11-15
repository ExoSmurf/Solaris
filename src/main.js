import { bindErrorScreen, forcedError, hideErrorScreen, showErrorScreen, supportsWebGL } from './app/support.js';

bindErrorScreen();

const forced = forcedError();
if (forced === 'webgl' || (!forced && !supportsWebGL())) {
    showErrorScreen('webgl');
} else {
    hideErrorScreen();
    import('./app.js');
}
