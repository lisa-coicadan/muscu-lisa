#!/bin/bash
# Empreinte du contenu des fichiers du projet (sauf fichiers ignorés), sans rien modifier dans git.
# « bash empreinte.sh debut » (démarrage d'une session cloud) : la note comme point de départ.
# Sans argument : l'affiche.
cd "${CLAUDE_PROJECT_DIR:-.}" || exit 1
dir=$(git rev-parse --absolute-git-dir) || exit 1

empreinte() {
  local index
  index=$(mktemp) || return 1
  cp "$dir/index" "$index" 2>/dev/null
  GIT_INDEX_FILE="$index" git add -A >/dev/null 2>&1 && GIT_INDEX_FILE="$index" git write-tree
  local code=$?
  rm -f "$index"
  return $code
}

if [ "$1" = "debut" ]; then
  [ "$CLAUDE_CODE_REMOTE" = "true" ] || exit 0
  valeur=$(empreinte) && echo "$valeur" > "$dir/claude-derniere-empreinte"
  exit 0
fi
empreinte
