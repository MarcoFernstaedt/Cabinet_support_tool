#!/usr/bin/env bash
set -euo pipefail

cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.."
: "${TEST_DATABASE_ADMIN_URL:?Set the isolated SQL Server admin URL}"
: "${SHELL_DATABASE_CONTAINER:?Set the SQL Server Docker container name}"
: "${SHELL_CABINET_SSH:?Set the test cabinet SSH host alias}"
: "${SHELL_SSH_USER:?Set the cabinet SSH account}"
: "${SHELL_SSH_IDENTITY:?Set the path to its authorized identity file}"
: "${SHELL_PLATFORM_HOST:?Set the public platform IPv4 address}"
export SHELL_OFF_NETWORK=1 SHELL_PLATFORM_PORT=8443

npm --prefix server run build
exec node scripts/acceptance/session-shell-cabinet.mjs
