# shellcheck shell=bash
# Source-able: load_env_file <file> exports KEY=value lines from a dotenv file
# without overriding variables already in the environment. Secret values in the
# repo's .env files are `op://<vault>/<item>/<KEY>` references that `op run`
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
    case "$value" in
      \"*\"*) value="${value#\"}"; value="${value%%\"*}" ;;
      \'*\'*) value="${value#\'}"; value="${value%%\'*}" ;;
      *) value="${value%%[[:space:]]#*}"; value="${value%"${value##*[![:space:]]}"}" ;;
    esac
    # Unlike `source`, this never runs commands, so `$(cat key.pub)` would be
    # passed on as text: Ansible would then install it as an SSH key.
    if [[ "$value" == *'$('* || "$value" == *'`'* ]]; then
      echo "load_env_file: $key in $file holds a shell command; write the value itself." >&2
      return 1
    fi
    [[ "$value" == op://* ]] && continue
    export "$key=$value"
  done < "$file"
}
