import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { ErrorScreen } from './ErrorScreen.tsx';
import type { ErrorReason } from './ErrorScreen.tsx';

let root: Root | null = null;

/**
 * Pokazuje ekran błędu nad całą stroną. Działa też wtedy, gdy sceny i reszty interfejsu nie da się uruchomić.
 */
export function showErrorScreen(reason: ErrorReason) {
    root ??= createRoot(document.getElementById('errorRoot')!);
    root.render(<ErrorScreen reason={reason} onClose={() => root?.render(null)} />);
}
