#!/bin/sh
set -eu

DATABASE_URL="$(node -e '
const { readFileSync } = require("node:fs");
const url = new URL("postgresql://db:5432/?schema=public");
url.username = encodeURIComponent(process.env.POSTGRES_USER);
url.password = encodeURIComponent(readFileSync("/app/local-secrets/db-password", "utf8"));
url.pathname = "/" + encodeURIComponent(process.env.POSTGRES_DB);
process.stdout.write(url.href);
')"
JWT_SECRET="$(cat /app/local-secrets/jwt-secret)"
export DATABASE_URL JWT_SECRET

exec "$@"
