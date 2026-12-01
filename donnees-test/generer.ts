// Écrit les fichiers de test à côté de ce script, avec des dates calculées à partir d'aujourd'hui.
//   npx vite-node donnees-test/generer.ts
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fichiersDeTest } from './jeux';

const dossier = dirname(fileURLToPath(import.meta.url));
const now = new Date();

for (const [nom, contenu] of Object.entries(fichiersDeTest(now))) {
  writeFileSync(join(dossier, nom), contenu);
  console.log(`✔ ${nom} (${Math.round(Buffer.byteLength(contenu) / 1024)} Ko)`);
}
console.log(`Dates calculées à partir du ${now.toISOString().split('T')[0]}.`);
