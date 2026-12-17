// Fenêtre commune de l'écran Volume.
export const POPUP = 'outline-none max-h-[90vh] w-[calc(100%-2rem)] max-w-sm gap-3 overflow-y-auto rounded-2xl bg-card p-4 [&>button]:right-1 [&>button]:top-1 [&>button]:flex [&>button]:h-11 [&>button]:w-11 [&>button]:items-center [&>button]:justify-center';
// Le clavier ne doit pas s'ouvrir tout seul à l'ouverture.
export const focusPopup = (e: Event) => { e.preventDefault(); (e.currentTarget as HTMLElement).focus(); };
