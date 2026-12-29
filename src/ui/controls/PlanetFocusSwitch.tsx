import { useSolar } from '../../hooks/useSolar.ts';
import { SolarScene } from '../../scene/createSolarScene.ts';

const FOCUS_MODES = ['focusLock', 'focusHold', 'focusZoom', 'focused'];

export function PlanetFocusSwitch({ scene }: { scene: SolarScene }) {
    const { mode, isBusy } = useSolar(scene);
    const isFocused = FOCUS_MODES.includes(mode);

    return (
        <div className="focus">
            <input id="switch" className="switch" type="checkbox"
                disabled={isBusy || mode === 'overview'}
                checked={isFocused}
                onChange={() => scene.setFocus(!isFocused)} />
            <label htmlFor="switch">
                <span className="switch-x-text">Planet Focus: </span>
                <span className="switch-x-toggletext">
                    <span className="switch-x-unchecked"><span className="switch-x-hiddenlabel">Unchecked: </span>&nbsp;&nbsp;Off</span>
                    <span className="switch-x-checked"><span className="switch-x-hiddenlabel">Checked: </span>&nbsp;&nbsp;On</span>
                </span>
            </label>
        </div>
    );
}
