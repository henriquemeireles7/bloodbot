#!/bin/sh
# BloodBot installer for macOS (Apple silicon) and Linux (x86-64).
#
#   curl -fsSL https://raw.githubusercontent.com/henriquemeireles7/bloodbot/main/install.sh | sh
#
# While the repo is private, use the signed-in GitHub CLI instead:
#   gh api repos/henriquemeireles7/bloodbot/contents/install.sh -H 'Accept: application/vnd.github.raw' | sh
#
# Downloads the latest release, checks it against SHA256SUMS, installs the
# binary to ~/.local/bin (override with BLOODBOT_BIN_DIR), then starts the
# background service and adds BloodBot.app / an app-menu entry.
# Options: --version vX.Y.Z  --no-service  --no-app  --dry-run
set -eu

REPO="henriquemeireles7/bloodbot"
BIN_DIR="${BLOODBOT_BIN_DIR:-$HOME/.local/bin}"
VERSION="latest"
SERVICE=1
APP=1
DRY=0

while [ $# -gt 0 ]; do
  case "$1" in
    --version) VERSION="$2"; shift 2 ;;
    --no-service) SERVICE=0; shift ;;
    --no-app) APP=0; shift ;;
    --dry-run) DRY=1; shift ;;
    -h|--help) sed -n '2,13p' "$0" 2>/dev/null || true; exit 0 ;;
    *) echo "install.sh: unknown option $1" >&2; exit 2 ;;
  esac
done

say() { printf '%s\n' "$*"; }
die() { printf 'install.sh: %s\n' "$*" >&2; exit 1; }

case "$(uname -s)" in
  Darwin) OS=darwin ;;
  Linux) OS=linux ;;
  *) die "unsupported system $(uname -s); build from source: https://github.com/$REPO" ;;
esac
case "$(uname -m)" in
  arm64|aarch64) ARCH=arm64 ;;
  x86_64|amd64) ARCH=x86_64 ;;
  *) die "unsupported CPU $(uname -m)" ;;
esac
ASSET="bloodbot-$OS-$ARCH.tar.gz"
case "$OS-$ARCH" in
  darwin-arm64|linux-x86_64) ;;
  *) die "no prebuilt $ASSET yet; build from source: https://github.com/$REPO" ;;
esac

if [ "$VERSION" != "latest" ]; then
  printf '%s\n' "$VERSION" | grep -Eq '^v[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z._-]+)?$' || die "invalid --version '$VERSION' (expected vX.Y.Z)"
fi

if [ -n "${BLOODBOT_RELEASE_BASE:-}" ]; then
  BASE="$BLOODBOT_RELEASE_BASE"   # a mirror, or file:///path/to/dist for testing
elif [ "$VERSION" = "latest" ]; then
  BASE="https://github.com/$REPO/releases/latest/download"
else
  BASE="https://github.com/$REPO/releases/download/$VERSION"
fi

if [ "$DRY" = 1 ]; then
  say "would download $BASE/$ASSET"
  say "would verify it against $BASE/SHA256SUMS"
  say "would install $BIN_DIR/bloodbot"
  [ "$SERVICE" = 1 ] && say "would run: bloodbot service install"
  [ "$APP" = 1 ] && say "would run: bloodbot app install"
  exit 0
fi

command -v curl >/dev/null 2>&1 || die "curl is required"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT INT TERM

# Plain HTTPS first; if that fails (for example a private repo) and the
# GitHub CLI is signed in, fetch the same release files through it.
fetch_release() {
  if [ -z "${BLOODBOT_RELEASE_BASE:-}" ]; then
    curl -fsSL --proto '=https' --tlsv1.2 --retry 3 -o "$TMP/$ASSET" "$BASE/$ASSET" 2>/dev/null &&
      curl -fsSL --proto '=https' --tlsv1.2 --retry 3 -o "$TMP/SHA256SUMS" "$BASE/SHA256SUMS" 2>/dev/null && return 0
  else
    curl -fsSL --retry 3 -o "$TMP/$ASSET" "$BASE/$ASSET" 2>/dev/null &&
      curl -fsSL --retry 3 -o "$TMP/SHA256SUMS" "$BASE/SHA256SUMS" 2>/dev/null && return 0
    return 1
  fi
  command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1 || return 1
  say "Plain download failed; trying the signed-in GitHub CLI ..."
  if [ "$VERSION" = "latest" ]; then
    gh release download --repo "$REPO" --pattern "$ASSET" --pattern SHA256SUMS --dir "$TMP" --clobber
  else
    gh release download "$VERSION" --repo "$REPO" --pattern "$ASSET" --pattern SHA256SUMS --dir "$TMP" --clobber
  fi
}

say "Downloading $ASSET ..."
fetch_release || die "download failed: $BASE/$ASSET (private repo? sign in with: gh auth login)"

WANT="$(awk -v f="$ASSET" '$2 == f || $2 == "*" f { print $1 }' "$TMP/SHA256SUMS")"
[ -n "$WANT" ] || die "$ASSET is not listed in SHA256SUMS"
if command -v sha256sum >/dev/null 2>&1; then
  GOT="$(sha256sum "$TMP/$ASSET" | awk '{print $1}')"
else
  GOT="$(shasum -a 256 "$TMP/$ASSET" | awk '{print $1}')"
fi
[ "$WANT" = "$GOT" ] || die "checksum mismatch for $ASSET (want $WANT, got $GOT)"

if tar -tzf "$TMP/$ASSET" | grep -Eq '(^/|^\.\./|/\.\./|/\.\.$)'; then
  die "archive contains unsafe path entries"
fi
tar -xzf "$TMP/$ASSET" -C "$TMP"
[ -f "$TMP/bloodbot" ] && [ ! -L "$TMP/bloodbot" ] && [ -x "$TMP/bloodbot" ] || die "archive has no regular bloodbot binary"
mkdir -p "$BIN_DIR"
# Replace by rename via an exclusive temp file so symlinks or races cannot redirect writes.
STAGED="$(mktemp "$BIN_DIR/.bloodbot.new.XXXXXX")"
cp -- "$TMP/bloodbot" "$STAGED"
chmod 755 -- "$STAGED"
if [ "$OS" = darwin ]; then
  xattr -d com.apple.quarantine "$STAGED" 2>/dev/null || true
  codesign --force --sign - "$STAGED" 2>/dev/null || true
fi
mv -f -- "$STAGED" "$BIN_DIR/bloodbot"
say "Installed $("$BIN_DIR/bloodbot" version) to $BIN_DIR/bloodbot"

if [ "$SERVICE" = 1 ]; then
  if "$BIN_DIR/bloodbot" service status >/dev/null 2>&1; then
    "$BIN_DIR/bloodbot" service install >/dev/null && say "Background service updated and restarted." || say "Could not update the service; run: bloodbot service install"
  else
    "$BIN_DIR/bloodbot" service install || say "Could not start the service; run: bloodbot serve"
  fi
fi
if [ "$APP" = 1 ]; then
  "$BIN_DIR/bloodbot" app install || true
fi

case ":$PATH:" in
  *":$BIN_DIR:"*) ;;
  *) say ""; say "Add BloodBot to your PATH:  export PATH=\"$BIN_DIR:\$PATH\"" ;;
esac
say ""
say "Done. Open BloodBot from your apps, or run: bloodbot open"
