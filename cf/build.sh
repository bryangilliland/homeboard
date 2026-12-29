#!/usr/bin/env bash
# Builds the static frontend and Cloudflare Worker. Pass --deploy to publish.
set -euo pipefail

cf="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
root="$(dirname "$cf")"
cd "$root"

deploy=false
case "${1:-}" in
  "") ;;
  --deploy) deploy=true ;;
  *) echo "Usage: bash cf/build.sh [--deploy]" >&2; exit 1 ;;
esac

if "$deploy"; then
  : "${CLOUDFLARE_ACCOUNT_ID:?Set CLOUDFLARE_ACCOUNT_ID before deploying.}"
  : "${CLOUDFLARE_API_TOKEN:?Set CLOUDFLARE_API_TOKEN before deploying.}"
  export CLOUDFLARE_ACCOUNT_ID CLOUDFLARE_API_TOKEN
fi

next="$root/node_modules/next/dist/bin/next"
if [[ ! -f "$next" ]]; then
  echo "Dependencies are missing. Run npm ci first." >&2
  exit 1
fi

# An isolated copy leaves the local Next.js server configuration untouched.
tmp="$(mktemp -d "$root/.cf-build.XXXXXX")"
trap 'rm -rf -- "$tmp"' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

cp -R "$root/src" "$root/public" "$root/package.json" "$root/tsconfig.json" "$tmp/"
rm -rf -- "$tmp/src/app/api"
ln -s "$root/node_modules" "$tmp/node_modules"

cat > "$tmp/next.config.mjs" <<'EOF'
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

export default {
  output: "export",
  images: { unoptimized: true },
  outputFileTracingRoot: dirname(fileURLToPath(import.meta.url)),
  eslint: { ignoreDuringBuilds: true },
};
EOF

(
  cd "$tmp"
  NEXT_TELEMETRY_DISABLED=1 node "$next" build
)

cd "$cf"
bundle_args=(
  worker.ts --bundle --format=esm --target=es2022
  --outfile=dist-worker/worker.js
  --alias:next/server=./next-server-shim.ts
  --alias:@/lib/ssrf=./ssrf-worker.ts
)
if [[ -x "$root/node_modules/.bin/esbuild" ]]; then
  "$root/node_modules/.bin/esbuild" "${bundle_args[@]}"
elif command -v esbuild >/dev/null 2>&1; then
  esbuild "${bundle_args[@]}"
else
  npx --yes esbuild@0.28.2 "${bundle_args[@]}"
fi

rm -rf -- "$cf/out"
mv "$tmp/out" "$cf/out"

cd "$root"
if "$deploy"; then
  if [[ -x "$root/node_modules/.bin/wrangler" ]]; then
    "$root/node_modules/.bin/wrangler" deploy --config cf/wrangler.jsonc
  else
    npx --yes wrangler@4.177.0 deploy --config cf/wrangler.jsonc
  fi
fi
