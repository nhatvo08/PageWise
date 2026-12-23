#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

PORTABLE_DIR="$PWD/.pagewise/runtime/node-v24"
NODE_BIN=""

is_compatible_node() {
  local bin="$1"
  local ver major
  ver="$("$bin" -p "process.versions.node" 2>/dev/null || true)"
  if [[ "$ver" =~ ^([0-9]+)\. ]]; then
    major="${BASH_REMATCH[1]}"
    if (( major >= 24 && major % 2 == 0 )); then
      return 0
    fi
  fi
  return 1
}

if [[ "${PAGEWISE_USE_PORTABLE_NODE:-0}" != "1" ]] && command -v node >/dev/null 2>&1; then
  SYS_NODE="$(command -v node)"
  if is_compatible_node "$SYS_NODE"; then
    NODE_BIN="$SYS_NODE"
  fi
fi

if [[ -z "$NODE_BIN" && -x "$PORTABLE_DIR/bin/node" ]]; then
  NODE_BIN="$PORTABLE_DIR/bin/node"
fi

if [[ -z "$NODE_BIN" ]]; then
  echo "[pagewise] Compatible Node.js 24 LTS not found on PATH."
  echo "[pagewise] Máy chưa có Node.js 24 LTS tương thích. Đang tự động tải Node 24 LTS portable..."

  OS_RAW="$(uname -s)"
  ARCH_RAW="$(uname -m)"
  case "$OS_RAW" in
    Darwin) OS_NAME="darwin" ;;
    Linux)  OS_NAME="linux" ;;
    *)
      echo "[pagewise] Unsupported OS: $OS_RAW. Please install Node.js 24 LTS from https://nodejs.org/"
      exit 1
      ;;
  esac

  case "$ARCH_RAW" in
    x86_64|amd64)  ARCH_NAME="x64" ;;
    arm64|aarch64) ARCH_NAME="arm64" ;;
    *)
      echo "[pagewise] Unsupported CPU architecture: $ARCH_RAW. Please install Node.js 24 LTS manually."
      exit 1
      ;;
  esac

  BASE_URL="https://nodejs.org/dist/latest-v24.x/"
  RUNTIME_ROOT="$PWD/.pagewise/runtime"
  mkdir -p "$RUNTIME_ROOT"

  fetch_text() {
    if command -v curl >/dev/null 2>&1; then
      curl -fsSL "$1"
    elif command -v wget >/dev/null 2>&1; then
      wget -qO- "$1"
    else
      echo "[pagewise] Neither curl nor wget is installed. Please install Node.js 24 LTS from https://nodejs.org/" >&2
      exit 1
    fi
  }

  fetch_file() {
    if command -v curl >/dev/null 2>&1; then
      curl -fSL "$1" -o "$2"
    elif command -v wget >/dev/null 2>&1; then
      wget -O "$2" "$1"
    else
      echo "[pagewise] Neither curl nor wget is installed." >&2
      exit 1
    fi
  }

  SUMS="$(fetch_text "${BASE_URL}SHASUMS256.txt")"
  MATCH_LINE="$(printf '%s\n' "$SUMS" | grep -E "node-v24\.[0-9]+\.[0-9]+-${OS_NAME}-${ARCH_NAME}\.tar\.gz$" | head -n 1 || true)"
  if [[ -z "$MATCH_LINE" ]]; then
    echo "[pagewise] Could not locate Node 24 LTS archive for ${OS_NAME}-${ARCH_NAME}."
    exit 1
  fi

  EXPECTED_HASH="$(printf '%s\n' "$MATCH_LINE" | awk '{print $1}')"
  ARCHIVE_NAME="$(printf '%s\n' "$MATCH_LINE" | awk '{print $2}')"
  TMP_ARCHIVE="$RUNTIME_ROOT/$ARCHIVE_NAME"
  TMP_EXTRACT="$RUNTIME_ROOT/_extract_node24"

  echo "[pagewise] Downloading $ARCHIVE_NAME..."
  fetch_file "${BASE_URL}${ARCHIVE_NAME}" "$TMP_ARCHIVE"

  if command -v sha256sum >/dev/null 2>&1; then
    ACTUAL_HASH="$(sha256sum "$TMP_ARCHIVE" | awk '{print $1}')"
  elif command -v shasum >/dev/null 2>&1; then
    ACTUAL_HASH="$(shasum -a 256 "$TMP_ARCHIVE" | awk '{print $1}')"
  else
    ACTUAL_HASH="$EXPECTED_HASH"
  fi

  if [[ "$ACTUAL_HASH" != "$EXPECTED_HASH" ]]; then
    rm -f "$TMP_ARCHIVE"
    echo "[pagewise] SHA-256 verification failed for $ARCHIVE_NAME."
    exit 1
  fi

  rm -rf "$TMP_EXTRACT" "$PORTABLE_DIR"
  mkdir -p "$TMP_EXTRACT"
  tar -xzf "$TMP_ARCHIVE" -C "$TMP_EXTRACT"
  rm -f "$TMP_ARCHIVE"

  INNER_DIR="$(find "$TMP_EXTRACT" -mindepth 1 -maxdepth 1 -type d | head -n 1)"
  mv "$INNER_DIR" "$PORTABLE_DIR"
  rm -rf "$TMP_EXTRACT"

  NODE_BIN="$PORTABLE_DIR/bin/node"
  echo "[pagewise] Portable Node 24 LTS ready."
fi

export PATH="$(dirname "$NODE_BIN"):$PATH"
exec "$NODE_BIN" scripts/start-standalone.mjs --open "$@"
