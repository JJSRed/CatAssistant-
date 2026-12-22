#!/usr/bin/env bash
# Stop hook: when Claude goes idle, commit any changes locally. Never pushes.
cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0
[ -z "$(git status --porcelain)" ] && exit 0
# Don't commit in the middle of a merge or rebase.
git rev-parse -q --verify MERGE_HEAD >/dev/null && exit 0
[ -d .git/rebase-merge ] || [ -d .git/rebase-apply ] && exit 0

git add -A
# Safety net on top of .gitignore: never autosave a file that looks like a secret.
if git diff --cached --name-only | grep -Eiq '(^|/)\.env|\.(pem|key|pfx|p12|kdbx)$|credential|secret|password'; then
  git reset -q
  echo '{"systemMessage":"Autosave skipped: a changed file looks like a secret. Check git status."}'
  exit 0
fi
git commit -q -m "chore: autosave $(date '+%Y-%m-%d %H:%M')" && echo '{"systemMessage":"Progress saved (local commit, not pushed)."}'
