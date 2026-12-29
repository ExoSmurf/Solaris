import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { initDialogHistory } from './ui/dialog/dialogHistory.ts';
import { SolarPage } from './ui/SolarPage.tsx';

createRoot(document.getElementById('root')!).render(
    <StrictMode>
        <SolarPage />
    </StrictMode>,
);
initDialogHistory();
