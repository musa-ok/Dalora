#!/bin/zsh
set -e
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if [[ ! -x ../../bin/radar ]]; then
  (cd ../.. && go build -o bin/radar ./cmd/radar)
fi
if [[ ! -x node_modules/.bin/electron || ! -d node_modules/@modelcontextprotocol/sdk || ! -d node_modules/node-pty || ! -d node_modules/@xterm/addon-fit ]]; then npm ci; fi
exec npm start
