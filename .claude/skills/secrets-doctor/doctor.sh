#!/usr/bin/env bash
# Secrets doctor: compares key NAMES (never values) across local .env files,
# GitHub repo/environment secrets and variables, 1Password, and every reader
# in the repo. Prints orphans (stored, nobody reads) and gaps (read, not stored).
set -uo pipefail
ROOT="$(git rev-parse --show-toplevel)"; cd "$ROOT"
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
names() { grep -oE '^[A-Z_][A-Z0-9_]*=' "$1" 2>/dev/null | tr -d = | sort -u; }

for f in .env .env.dev .env.prod .env.example; do names "$f" > "$T/file:$f"; done
gh secret list   | awk '{print $1}' | sort > "$T/gh:secrets"
gh variable list | awk '{print $1}' | sort > "$T/gh:vars"
for e in $(gh api 'repos/{owner}/{repo}/environments' --jq '.environments[].name' 2>/dev/null); do
  gh secret list --env "$e"   | awk '{print $1}' | sort > "$T/gh:env:$e:secrets"
  gh variable list --env "$e" | awk '{print $1}' | sort > "$T/gh:env:$e:vars"
done
if command -v op >/dev/null; then  # may ask for Touch ID; only labels leave the pipe
  for v in Local-Mac Production-Polyglot; do
    op item get polyglot --vault "$v" --format=json </dev/null 2>/dev/null \
      | jq -r '.fields[].label' | grep -E '^[A-Z_][A-Z0-9_]*$' | sort -u > "$T/1password:$v"
    [[ -s "$T/1password:$v" ]] || echo "WARNING: could not read 1Password vault $v; its column is empty" >&2
  done
fi

rg -oN --no-filename 'secrets\.[A-Z_0-9]+' .github | sed 's/secrets\.//' | grep -v GITHUB_TOKEN | sort -u > "$T/wf-secrets"
rg -oN --no-filename 'vars\.[A-Z_0-9]+'    .github | sed 's/vars\.//'    | sort -u > "$T/wf-vars"

readers() {  # every non-doc, non-env file that names the key
  rg -l "\b$1\b" . --hidden -g '!node_modules' -g '!.git' -g '!.claude/worktrees' -g '!dist' \
     -g '!.env*' -g '!*.md' -g '!*.test.ts' -g '!.claude/skills/secrets-doctor/**' 2>/dev/null | tr '\n' ' '
}

echo "## Where each key lives and who reads it"
cat "$T"/file:* "$T"/gh:* "$T"/1password:* 2>/dev/null | sort -u | while read -r k; do
  where=""; for s in "$T"/file:* "$T"/gh:* "$T"/1password:*; do grep -qx "$k" "$s" 2>/dev/null && where+=" ${s##*/}"; done
  r="$(readers "$k")"
  printf '%-32s |%s\n%-32s |  readers: %s\n' "$k" "$where" "" "${r:-NONE  <-- orphan}"
done

echo; echo "## GitHub secrets no workflow reads (repo level)"; comm -13 "$T/wf-secrets" "$T/gh:secrets"
echo; echo "## GitHub vars no workflow reads (repo level)";    comm -13 "$T/wf-vars" "$T/gh:vars"
for s in "$T"/gh:env:*:secrets; do [[ -f $s ]] || continue
  echo; echo "## ${s##*/}: not read by any workflow"; comm -13 "$T/wf-secrets" "$s"; done
echo; echo "## Read by workflows, stored nowhere in GitHub (secrets)"
cat "$T"/gh:secrets "$T"/gh:env:*:secrets 2>/dev/null | sort -u | comm -23 "$T/wf-secrets" -
echo; echo "## Read by workflows, stored nowhere in GitHub (vars)"
cat "$T"/gh:vars "$T"/gh:env:*:vars 2>/dev/null | sort -u | comm -23 "$T/wf-vars" -
echo; echo "## Same name stored as both secret and var"; comm -12 "$T/gh:secrets" "$T/gh:vars"
