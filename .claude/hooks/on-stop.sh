#!/bin/bash
# Contrôle à l'arrêt : quand Claude pense avoir fini, on vérifie.
# Seulement dans une session cloud : sur le Mac de Lisa, ça bloquerait l'ordinateur.
[ "$CLAUDE_CODE_REMOTE" = "true" ] || exit 0
cd "$CLAUDE_PROJECT_DIR" || exit 2

# Aucun fichier changé depuis le début de la session (ou depuis le dernier contrôle réussi) :
# rien à vérifier, par exemple après une simple question. En cas de doute, on vérifie.
repere="$(git rev-parse --absolute-git-dir)/claude-derniere-empreinte"
actuelle=$(bash .claude/hooks/empreinte.sh)
if [ -n "$actuelle" ] && [ "$actuelle" = "$(cat "$repere" 2>/dev/null)" ]; then
  rm -f /tmp/check.tries; exit 0
fi

# Les contrôles passent : Claude peut s'arrêter
if bash scripts/check.sh > /tmp/check.log 2>&1 < /dev/null; then
  [ -n "$actuelle" ] && echo "$actuelle" > "$repere"
  rm -f /tmp/check.tries; exit 0
fi

# Toujours en échec après trois essais : on laisse Claude s'arrêter et le dire
echo try >> /tmp/check.tries
if [ "$(wc -l < /tmp/check.tries)" -gt 3 ]; then
  rm -f /tmp/check.tries
  echo '{"systemMessage": "scripts/check.sh échoue encore après trois essais"}'
  exit 0
fi

# Montrer à Claude ce qui a échoué, et le renvoyer au travail
echo "scripts/check.sh a échoué :" >&2
tail -n 80 /tmp/check.log | tail -c 8000 >&2
echo "Si un contrôle est faux ou bloqué, ne le contourne pas : dis ce qui bloque." >&2
exit 2
