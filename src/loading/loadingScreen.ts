import { loading as loadingConfig } from '../config/settings.ts';
import { forcedError } from '../app/support.ts';
import { showErrorScreen } from '../ui/error/showErrorScreen.tsx';

interface Options {
    isReady: () => boolean;
    onFinished: () => void;
}

/**
 * Ekran ładowania: odtwarza film, a po zakończeniu (gdy układ gotowy) wygasza go i pokazuje UI.
 * Gdy filmu nie da się wczytać, czeka tylko na układ.
 * @returns systemLoaded: wołane, gdy układ jest gotowy
 */
export function createLoadingScreen({ isReady, onFinished }: Options) {
    const vid = document.getElementById('loading') as HTMLVideoElement;
    const plate = document.getElementById('loadingPlane')!;
    const loadingText = document.getElementById('loadingText')!;
    const allLoaded = document.getElementById('allLoaded')!;
    let opacityVal = 100;
    const speedFall = 2.5;
    let opacityFall = false;
    let falldownInterval: number | undefined;
    let falldownHoldTimer: number | undefined;

    /**
     * Krok wygaszania ekranu ładowania.
     */
    function fall() {
        if (Number(vid.style.zIndex) === -10) return;
        vid.style.opacity = opacityVal + '%';
        plate.style.opacity = opacityVal + '%';
        loadingText.style.display = 'none';
        allLoaded.style.display = 'block';
        allLoaded.style.opacity = opacityVal + '%';
        if (Number(vid.style.opacity) > 0) {
            opacityVal -= speedFall;
        }
        if (opacityVal <= 5) {
            vid.style.zIndex = '-10';
            plate.style.zIndex = '-10';
            opacityFall = false;
        }
    }

    /**
     * Startuje wygaszanie po chwili pokazania komunikatu „all loaded”.
     */
    function startFalldown() {
        if (falldownInterval) clearInterval(falldownInterval);
        clearTimeout(falldownHoldTimer);
        loadingText.style.display = 'none';
        allLoaded.style.display = 'block';
        allLoaded.style.opacity = '100%';
        falldownHoldTimer = window.setTimeout(() => {
            falldownInterval = window.setInterval(() => {
                if (!opacityFall) {
                    clearInterval(falldownInterval);
                    return;
                }
                fall();
            }, 1);
        }, loadingConfig.allLoadedHold * 1000);
    }

    /**
     * Kończy ładowanie: pokazuje UI i wygasza ekran.
     */
    function finish() {
        opacityFall = true;
        onFinished();
        startFalldown();
        setTimeout(() => log.remove(), 1200);
    }

    /**
     * Kończy ładowanie bez filmu, jeśli film jest uszkodzony, a układ już gotowy.
     */
    function finishWithoutVideo() {
        if (vid.error && isReady() && !opacityFall) finish();
    }

    vid.addEventListener('ended', () => (isReady() ? finish() : playVideo()));
    vid.addEventListener('error', finishWithoutVideo);

    /**
     * Uruchamia wideo; gdy przeglądarka zablokuje autoodtwarzanie, pokazuje ekran błędu.
     */
    function playVideo() {
        if (forcedError() === 'autoplay') {
            showErrorScreen('autoplay');
            return;
        }
        const playing = vid.play();
        if (playing?.catch) {
            playing.catch((error) => {
                if (error.name === 'NotAllowedError') showErrorScreen('autoplay');
            });
        }
    }

    const log = document.createElement('p');
    log.id = 'bootLog';
    document.body.appendChild(log);
    const bootLines = ['> INIT CORE', '> LOAD SOLAR MODEL', '> CALIBRATE RADAR', '> SYSTEM ONLINE'];
    let bootIndex = 0;
    const typeBootLine = () => {
        if (bootIndex >= bootLines.length || !log.isConnected) return;
        log.textContent += (log.textContent ? '\n' : '') + bootLines[bootIndex++];
        setTimeout(typeBootLine, 450);
    };
    typeBootLine();
    playVideo();

    return { systemLoaded: finishWithoutVideo };
}
