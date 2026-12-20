#!/usr/bin/env bash
# Walidacja workflow GitHub Actions (actionlint). Bez sekretów.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if command -v actionlint >/dev/null 2>&1; then
  actionlint -color .github/workflows/*.yml
  exit $?
fi

# Download pinned binary if missing (linux/darwin amd64/arm64)
OS="$(uname -s | tr '[:upper:]' '[:lower:]')"
ARCH="$(uname -m)"
case "$ARCH" in
  x86_64|amd64) ARCH=amd64 ;;
  arm64|aarch64) ARCH=arm64 ;;
  *) echo "unsupported arch: $ARCH" >&2; exit 1 ;;
esac
case "$OS" in
  darwin|linux) ;;
  *) echo "unsupported os: $OS" >&2; exit 1 ;;
esac

VERSION="1.7.7"
CACHE_DIR="${XDG_CACHE_HOME:-$HOME/.cache}/dataguard-actionlint"
BIN="$CACHE_DIR/actionlint_${VERSION}_${OS}_${ARCH}"
mkdir -p "$CACHE_DIR"
if [ ! -x "$BIN" ]; then
  URL="https://github.com/rhysd/actionlint/releases/download/v${VERSION}/actionlint_${VERSION}_${OS}_${ARCH}.tar.gz"
  echo "→ download actionlint $VERSION"
  TMP="$(mktemp -d)"
  curl -fsSL "$URL" | tar -xz -C "$TMP" actionlint
  mv "$TMP/actionlint" "$BIN"
  chmod +x "$BIN"
  rm -rf "$TMP"
fi
"$BIN" -color .github/workflows/*.yml
