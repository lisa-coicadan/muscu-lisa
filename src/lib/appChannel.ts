// Deux versions de la même app : « Muscu Lisa » (tout le monde) et « Muscu DEV » (les
// essais sur son téléphone). Partagé entre la construction (vite.config.ts) et l'app.
export type AppChannel = 'prod' | 'dev';

// Sur Vercel, toute mise en ligne hors production (branche `dev`…) est une version d'essai.
export const channelFromVercel = (vercelEnv: string | undefined): AppChannel => (vercelEnv === 'preview' ? 'dev' : 'prod');

export function appIdentity(channel: AppChannel) {
  const dev = channel === 'dev';
  const dir = dev ? '/dev' : '';
  return {
    name: dev ? 'Muscu DEV' : 'Muscu Lisa',
    icon192: `${dir}/pwa-192x192.png`,
    icon512: `${dir}/pwa-512x512.png`,
    appleTouchIcon: `${dir}/apple-touch-icon.png`,
  };
}

// La version d'essai est publique (pour s'installer sur un iPhone) mais ne doit pas apparaître
// dans les moteurs de recherche : balise dans la page, et robots.txt qui refuse tout.
const NOINDEX = '<meta name="robots" content="noindex, nofollow">';
export const robotsTxt = (channel: AppChannel): string | null => (channel === 'dev' ? 'User-agent: *\nDisallow: /\n' : null);

// index.html est écrit pour la version de tout le monde ; la version d'essai le réécrit.
export function applyIdentityToHtml(html: string, channel: AppChannel): string {
  const { name, appleTouchIcon } = appIdentity(channel);
  const page = channel === 'dev' ? html.replace('<head>', `<head>\n    ${NOINDEX}`) : html;
  return page
    .replace(/(<meta name="apple-mobile-web-app-title" content=")[^"]*(")/, `$1${name}$2`)
    .replace(/(<link rel="apple-touch-icon" href=")[^"]*(")/, `$1${appleTouchIcon}$2`)
    .replace(/<title>[^<]*<\/title>/, `<title>${name}</title>`);
}

// Valeur injectée à la construction (voir `define` dans vite.config.ts).
export const currentChannel = (): AppChannel => (import.meta.env.VITE_APP_CHANNEL === 'dev' ? 'dev' : 'prod');
