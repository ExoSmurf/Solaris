import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';

export type ErrorReason = 'webgl' | 'load';

interface Props {
    reason: ErrorReason;
}

export function ErrorScreen({ reason }: Props) {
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
                <button type="button" className="error-button" id="errorRetry" onClick={() => window.location.reload()}>Reload</button><br />
                <a className="error-link" href="mobile.html">Browse only the gallery and contact</a>
            </div>
        </div>
    );
}

let root: Root | null = null;

/**
 * Pokazuje ekran błędu nad całą stroną. Działa też wtedy, gdy sceny i reszty interfejsu nie da się uruchomić.
 */
export function showErrorScreen(reason: ErrorReason) {
    root ??= createRoot(document.getElementById('errorRoot')!);
    root.render(<ErrorScreen reason={reason} />);
}
