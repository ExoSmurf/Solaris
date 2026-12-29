import { useSolar } from '../../hooks/useSolar.ts';
import { SolarScene } from '../../scene/createSolarScene.ts';

export function LowQualitySwitch({ scene }: { scene: SolarScene }) {
    const { lowQuality } = useSolar(scene);

    return (
        <div className="lowQuality" id="lowQuality">
            <input id="switch2" className="switch2" type="checkbox"
                checked={lowQuality} onChange={() => scene.setLowQuality(!lowQuality)} />
            <label htmlFor="switch2">
                <span className="switch-x-text2">Low Quality: </span>
                <span className="switch-x-toggletext2">
                    <span className="switch-x-unchecked2"><span className="switch-x-hiddenlabel2">Unchecked: </span>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Off</span>
                    <span className="switch-x-checked2"><span className="switch-x-hiddenlabel2">Checked: </span>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;On</span>
                </span>
            </label>
        </div>
    );
}
