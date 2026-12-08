#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
publish=false
message="공식 홈페이지 동기화"
while (( $# )); do
  case "$1" in
    --push) publish=true; shift ;;
    -m) [[ $# -ge 2 ]] || { echo '커밋 메시지를 입력하세요.' >&2; exit 2; }; message=$2; shift 2 ;;
    *) echo '사용법: sync-and-publish.sh [--push] [-m "커밋 메시지"]' >&2; exit 2 ;;
  esac
done
if "$publish" && [[ "$(git branch --show-current)" != main ]]; then
  echo '자동 배포는 main 브랜치에서 실행하세요.' >&2
  exit 1
fi
PYTHONDONTWRITEBYTECODE=1 python3 scripts/site_bundle.py
if "$publish"; then
  git add -A -- site scripts .github/workflows README.md .gitignore
  if ! git diff --cached --quiet; then
    git commit -m "$message"
  fi
  git push -u origin main
fi
