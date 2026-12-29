export function Hud() {
    return (
        <>
            <p id="cameraStatus" data-state="hidden" />

            <div id="lockBrackets" data-state="hidden">
                <span className="bracket top-left" />
                <span className="bracket top-right" />
                <span className="bracket bottom-left" />
                <span className="bracket bottom-right" />
                <span className="bracket-label" />
                <div className="bracket-readout">
                    <span className="bracket-delta" />
                    <span className="bracket-progress">
                        <span className="bracket-progress-fill" />
                    </span>
                </div>
            </div>

            <div id="targetReticle" data-state="hidden">
                <span className="reticle-corner top-left" />
                <span className="reticle-corner top-right" />
                <span className="reticle-corner bottom-left" />
                <span className="reticle-corner bottom-right" />
                <span className="reticle-tick top" />
                <span className="reticle-tick bottom" />
                <span className="reticle-tick left" />
                <span className="reticle-tick right" />
                <span className="reticle-name" />
                <span className="reticle-hint">LMB // LOCK TARGET</span>
            </div>

            <p id="cursorHint" data-state="hidden" />
            <div id="warpVignette" aria-hidden="true" />

            <div id="container" className="container">
                <img id="arrow" src="textures/arrow.webp" alt="" draggable={false} />
            </div>
        </>
    );
}
