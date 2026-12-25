#!/usr/bin/env bash
# Confere se cada arquivo publicado está igual no ar.
# Uso: scripts/conferir-site.sh PASTA https://ID.web.app
set -euo pipefail
cd "$1"
site="$2"
tmp="$(mktemp)"
trap 'rm -f "$tmp"' EXIT

confere() {
  curl -fsSL --compressed --max-time 30 -o "$tmp" "$site/$1?v=$RANDOM" && cmp -s "$tmp" "$1"
}

falhou=0
while IFS= read -r arquivo; do
  ok=0
  for espera in 0 5 15; do
    sleep "$espera"
    if confere "$arquivo"; then ok=1; break; fi
  done
  if [ "$ok" = 1 ]; then echo "ok        $arquivo"; else echo "DIFERENTE $arquivo"; falhou=1; fi
done < <(find . -type f -not -path '*/.*' -not -name firebase.json | sed 's|^\./||' | sort)
exit "$falhou"
