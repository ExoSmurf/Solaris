import { Fragment } from 'react';
import { bodyInfo } from '../../config/info.ts';
import { useSolar } from '../../hooks/useSolar.ts';
import type { SolarScene } from '../../scene/createSolarScene.ts';

function Lines({ text = '' }: { text?: string }) {
    const lines = text.replaceAll('&nbsp;', '\u00A0').split('<br>');

    return lines.map((line, i) => (
        <Fragment key={i}>
            {i > 0 && <br />}
            {line}
        </Fragment>
    ));
}

export function PlanetCards({ scene }: { scene: SolarScene }) {
    const { bodyId } = useSolar(scene);
    if (!bodyId) return null;

    const planet = bodyInfo[bodyId];

    return (
        <>
            <div id="nameBox">
                <div id="nameBoxImg"></div>
                <p className="inspekcja" id="name">{planet.name}</p>
            </div>
            <div id="idBox">
                <div id="idBoxImg"></div>
                <p className="inspekcja" id="id">{planet.code}</p>
            </div>
            <div id="diamBox">
                <div id="diamBoxImg"></div>
                <p className="inspekcja" id="diam">Diameter:</p> <br />
                <p className="inspekcja" id="informacjeDiam">{planet.diameter}</p>
            </div>
            <div id="massBox">
                <div id="massBoxImg"></div>
                <p className="inspekcja" id="mass">Mass:</p> <br />
                <p className="inspekcja" id="informacjeMass">{planet.mass}</p>
            </div>
            <div id="ressBox">
                <div id="ressBoxImg"></div>
                <p className="inspekcja" id="resources">Resources:</p> <br />
                <p className="inspekcja" id="informacjeRess"><Lines text={planet.resources} /></p>
            </div>
            <div id="bulkBox">
                <div id="bulkBoxImg"></div>
                <p className="inspekcja" id="usefulData">Useful Data:</p><br />
                <p className="inspekcja" id="informacjeOrbitalPeriod"><Lines text={planet.orbitalPeriod} /></p>
                <br />
                <p className="inspekcja" id="informacjeTemperature"><Lines text={planet.temperature} /></p>
                <br />
                <p className="inspekcja" id="informacjeAxialTilt"><Lines text={planet.axialTilt} /></p>
            </div>
        </>
    );
}

export function PlanetDescription({ scene }: { scene: SolarScene }) {
    const { bodyId } = useSolar(scene);

    return <p className='inspekcja' id='informacje'>{bodyId && bodyInfo[bodyId].text}</p>;

}
