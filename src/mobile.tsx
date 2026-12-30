import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { initDialogHistory } from './ui/dialog/dialogHistory.ts';
import { MobilePage } from './ui/mobile/MobilePage.tsx';

initDialogHistory();
createRoot(document.getElementById('root')!).render(
    <StrictMode>
        <MobilePage />
    </StrictMode>,
);
