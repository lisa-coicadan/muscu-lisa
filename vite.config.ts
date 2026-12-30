import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import fs from "fs";
import { VitePWA } from "vite-plugin-pwa";
import { AppChannel, appIdentity, applyIdentityToHtml, channelFromVercel, robotsTxt } from "./src/lib/appChannel";

// Identifiant unique par build, injecté dans index.html (voir le plugin ci-dessous) pour
// que le client puisse détecter une nouvelle version par un simple fetch de la page —
// voir le commentaire dans PWAUpdatePrompt.tsx pour le pourquoi (le check de mise à jour
// natif du service worker est trop capricieux sur iOS/WebKit pour qu'on s'y fie seul).
const buildId = String(Date.now());

// Lu via fs plutôt qu'un import JSON ESM (évite les soucis d'assertion de type selon
// l'environnement Node) — le hook .claude/hooks/version-bump/ maintient ce champ à jour.
const appVersion = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "package.json"), "utf-8")
).version as string;

// APP_CHANNEL permet d'essayer la version « Muscu DEV » en local.
const channel: AppChannel = process.env.APP_CHANNEL === "dev" ? "dev" : channelFromVercel(process.env.VERCEL_ENV);
const identity = appIdentity(channel);
const prodRelease = (JSON.parse(fs.readFileSync(path.resolve(__dirname, "release.json"), "utf-8")).lastProd as number) + 1; // numéro de la mise en production en cours (voir dev-gate/guard-push-post.mjs)
let outDir = "dist";

export default defineConfig(() => ({
  define: { "import.meta.env.VITE_APP_CHANNEL": JSON.stringify(channel) },
  server: {
    host: "::",
    port: 8080,
    hmr: { overlay: false },
  },
  plugins: [
    react(),
    // Version d'essai : un robots.txt qui refuse tout remplace celui de public/.
    {
      name: "dev-robots",
      apply: "build",
      configResolved(config: { root: string; build: { outDir: string } }) {
        outDir = path.resolve(config.root, config.build.outDir);
      },
      closeBundle() {
        const text = robotsTxt(channel);
        if (text) fs.writeFileSync(path.join(outDir, "robots.txt"), text);
      },
    },
    {
      name: "inject-build-id",
      transformIndexHtml(html: string) {
        return applyIdentityToHtml(html, channel).replace(
          "<head>",
          `<head>\n    <meta name="app-build-id" content="${buildId}" />\n    <meta name="app-version" content="${appVersion}" />\n    <meta name="app-release" content="${prodRelease}" />`
        );
      },
    },
    // Copie de la page de départ, gardée sur le téléphone avec le reste : ouvre l'app sans réseau
    // (public/offline-start.js). Copie faite avant que VitePWA liste les fichiers à garder.
    {
      name: "app-shell",
      apply: "build",
      writeBundle() {
        fs.copyFileSync(path.join(outDir, "index.html"), path.join(outDir, "app-shell.html"));
      },
    },
    VitePWA({
      registerType: "autoUpdate",
      // "auto" ne détecte pas fiablement notre appel manuel à `virtual:pwa-register`
      // (bug de timing dans vite-plugin-pwa 1.x : la détection tombe après la
      // résolution des options) — il générait un `registerSW.js` en plus, avec un
      // `navigator.serviceWorker.register()` brut qui bypasse nos callbacks.
      // PWAUpdatePrompt.tsx gère déjà l'enregistrement, donc on désactive l'injection.
      injectRegister: false,
      includeAssets: ["favicon.ico"],
      workbox: {
        importScripts: ["offline-start.js", "push-sw.js"],
        // Défaut de vite-plugin-pwa ("index.html") : ça fait intercepter TOUTE navigation
        // par le SW, qui sert alors le index.html précaché par le SW actuellement actif —
        // même un reload ou une réouverture d'icône, peu importe ce qu'il y a sur le
        // réseau. Combiné à injectRegister:false ci-dessus (qui désactive aussi l'injection
        // auto de skipWaiting/clientsClaim, voir juste en dessous), un SW une fois installé
        // ne se faisait jamais remplacer : piège permanent, confirmé en prod (sw.js live
        // inspecté). On désactive complètement l'interception du shell HTML — la fraîcheur
        // d'index.html repose uniquement sur le réseau (déjà cache-control: no-cache côté
        // serveur, vérifié). Le SW garde le précache des assets JS/CSS/images pour l'offline.
        navigateFallback: null,
        skipWaiting: true,
        clientsClaim: true,
        // Piège restant même avec navigateFallback:null (confirmé en lisant le code source
        // de workbox-precaching/PrecacheRoute.js) : le SW précache "index.html" et ajoute
        // une route qui matche explicitement "/" vers cette entrée précachée (résolution
        // "directoryIndex"), INDÉPENDAMMENT de navigateFallback — ça ne concerne que les
        // navigations non matchées. Donc "/" restait servi depuis le cache du SW installé,
        // jamais depuis le réseau, sur reload comme sur réouverture d'icône. C'est aussi ce
        // qui rendait notre propre check de version (fetch('/') dans PWAUpdatePrompt.tsx)
        // aveugle : il comparait la version au SW... avec lui-même. On exclut totalement
        // index.html du précache : plus aucune route SW ne matche "/", il tombe toujours
        // sur le réseau (fallbackToNetwork, comportement par défaut du PrecacheController).
        // Seule exception, sans réseau : offline-start.js rend alors la copie app-shell.html.
        globIgnores: ["**/index.html"],
      },
      manifest: {
        name: identity.name,
        short_name: identity.name,
        description: "Personal fitness tracker with 5/3/1 programming",
        theme_color: "#111114",
        background_color: "#111114",
        display: "standalone",
        orientation: "portrait",
        icons: [
          { src: identity.icon192, sizes: "192x192", type: "image/png" },
          { src: identity.icon512, sizes: "512x512", type: "image/png" },
        ],
      },
    }),
    // Sans la page gardée, l'app ne s'ouvrirait plus sans réseau et rien ne le montrerait : on refuse alors
    // de construire l'app (GitHub et Vercel s'arrêtent, l'ancienne version reste en ligne).
    {
      name: "app-shell-check",
      apply: "build",
      enforce: "post",
      closeBundle: {
        order: "post",
        sequential: true,
        handler() {
          const read = (file: string) => fs.readFileSync(path.join(outDir, file), "utf-8");
          // Installation depuis un lien d'invitation : la même app, mais elle s'ouvre la première fois avec le code
          // (« ./ » se lit par rapport à /invitation/<code>/app.webmanifest, voir vercel.json et src/lib/invite.ts).
          const manifest = JSON.parse(read("manifest.webmanifest"));
          const icons = manifest.icons.map((i: { src: string }) => ({ ...i, src: `/${i.src.replace(/^\//, "")}` }));
          fs.writeFileSync(path.join(outDir, "invitation.webmanifest"), JSON.stringify({ ...manifest, id: "/", start_url: "./", scope: "/", icons }));
          const sw = read("sw.js");
          if (read("app-shell.html") !== read("index.html") || !sw.includes("app-shell.html") || !sw.includes("offline-start.js")) {
            throw new Error("Page de départ hors connexion absente de la version construite (app-shell.html).");
          }
        },
      },
    },
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
