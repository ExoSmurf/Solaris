export type ErrorReason = 'webgl' | 'autoplay' | 'load';

interface Props {
    reason: ErrorReason;
    onClose: () => void;
}

export function ErrorScreen({ reason, onClose }: Props) {
    function startAnyway() {
        const video = document.querySelector<HTMLVideoElement>('#loading')!;
        video.play().then(onClose).catch(() => {});
    }

    return (
        <div id="errorScreen">
            <div className="error-panel">
                <h1>Solaris</h1>
                {reason === 'webgl' && (
                    <div>
                        <p>This experience needs WebGL, which is turned off in your browser.</p>
                        <ol>
                            <li>Open Firefox <strong>Settings</strong> and go to <strong>General</strong>.</li>
                            <li>In <strong>Performance</strong>, untick <strong>Use recommended performance settings</strong>.</li>
                            <li>Tick <strong>Use hardware acceleration when available</strong>, then restart Firefox.</li>
                        </ol>
                    </div>
                )}
                {reason === 'load' && (
                    <p>Some planets did not load. Check your connection and reload the page.</p>
                )}
                {reason === 'autoplay' && (
                    <div>
                        <p>Firefox blocked the intro video from playing automatically.</p>
                        <ol>
                            <li>Click the icon before the address bar and open the site permissions.</li>
                            <li>Set <strong>Autoplay</strong> to <strong>Allow Audio and Video</strong>, then reload.</li>
                        </ol>
                        <button type="button" className="error-button" onClick={startAnyway}>Start anyway</button>
                    </div>
                )}
                <button type="button" className="error-button" id="errorRetry" onClick={() => window.location.reload()}>Reload</button><br />
                <a className="error-link" href="mobile.html">Browse only the gallery and contact</a>
            </div>
        </div>
    );
}
