import { createRoot } from 'react-dom/client';
import { EarthBuild } from './ui/entry/EarthBuild.tsx';

/** Part of the planet that gets built. The rest stays missing, like the page. */
const BUILT_PART = 0.42;

createRoot(document.getElementById('planet')!).render(<EarthBuild progress={BUILT_PART} />);
