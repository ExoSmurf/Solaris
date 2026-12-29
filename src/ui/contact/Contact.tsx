import { useState } from 'react';
import { CloseButton } from '../dialog/CloseButton.tsx';
import { Dialog } from '../dialog/Dialog.tsx';
import { openDialogWithHistory } from '../dialog/dialogHistory.ts';

const AVATAR = 'textures/images/avatar/ExoRendersmall.webp';
const AVATAR_HD = 'textures/images/avatar/ExoRendersmall2.webp';

export function Contact() {
    const [avatar, setAvatar] = useState(AVATAR);

    function loadHighRes() {
        const highRes = new Image();
        highRes.onload = () => setAvatar(AVATAR_HD);
        highRes.src = AVATAR_HD;
    }

    return (
        <>
            <button id="contact" className="nav-btn" onClick={() => openDialogWithHistory('contactDialog')}>Contact</button>
            <Dialog id="contactDialog">
                <div id="contactText">
                    <p id="contactText">
                        If you'd like to chat about your project, get an opinion or help, feel free to contact me either:
                    </p>
                    <div id="contactChoice">
                        <p id="contactTextChoice1">Add me to friends on Discord:<span id="nick"> 0x024_</span></p>
                        <p id="contactTextChoice2">
                            Join my Discord server: <a href="https://discord.gg/ATgG96j2z6" id="nick">https://discord.gg/ATgG96j2z6</a>
                            <br /><br />1. Navigate to channel <span id="nick">'#ticket-creation'.</span>
                            <br /><br />2. <span id="nick">React</span> to the bot's message with set reaction.
                            <br /><br />3. Now all that's left is to drop the info about terrain in need, or question.
                        </p>
                    </div>
                    <img src={avatar} alt="Avatar" id="avatar" loading="lazy" onLoad={loadHighRes} draggable={false} />
                </div>
                <CloseButton id="svgCloseContact" />
            </Dialog>
        </>
    );
}
