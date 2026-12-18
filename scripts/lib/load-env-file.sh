# shellcheck shell=bash
# Source-able: load_env_file <file> exports KEY=value lines from a dotenv file
# without overriding variables already in the environment. Secret values in the
# repo's .env files are `infisical://<env>/<KEY>` references that `infisical run`
# puts in the environment; a plain `source` would overwrite them with the reference.
# An unresolved reference is skipped, so callers see the variable as missing.
load_env_file() {
  local file="$1" line key value
  [[ -f "$file" ]] || return 0
  while IFS= read -r line || [[ -n "$line" ]]; do
    [[ "$line" =~ ^([A-Z_][A-Z0-9_]*)=(.*)$ ]] || continue
    key="${BASH_REMATCH[1]}"
    value="${BASH_REMATCH[2]}"
    [[ -n "${!key+x}" ]] && continue
    value="${value%\"}"; value="${value#\"}"; value="${value%\'}"; value="${value#\'}"
    [[ "$value" == infisical://* ]] && continue
    export "$key=$value"
  done < "$file"
}
