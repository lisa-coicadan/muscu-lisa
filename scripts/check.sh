#!/bin/bash
# Contrôles complets (types, tests, construction). Lancé par le hook Stop dans le cloud et utilisable à la main.
# Ne pas lancer sur le Mac de Lisa sans qu'elle le demande : la suite complète bloque son ordinateur.
set -e
npx tsc -p tsconfig.app.json --noEmit
npm test
npm run build
