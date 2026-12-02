#!/usr/bin/env bash
# ==============================================================================
# My Music — PostgreSQL Least-Privilege Application Role Initialization (FIND-012)
# Runs once on fresh PostgreSQL data directory initialization.
# Grants DML-only privileges (NO SUPERUSER, NO CREATEDB, NO CREATEROLE, NO DDL).
# ==============================================================================
set -euo pipefail

APP_USER="${POSTGRES_APP_USER:-mymusic_app}"
APP_PASS="${POSTGRES_APP_PASSWORD:?POSTGRES_APP_PASSWORD must be set}"

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
  DO \$\$
  BEGIN
    IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = '${APP_USER}') THEN
      CREATE ROLE "${APP_USER}" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD '${APP_PASS}';
    END IF;
  END
  \$\$;

  REVOKE ALL ON DATABASE "${POSTGRES_DB}" FROM PUBLIC;
  REVOKE CREATE ON SCHEMA public FROM PUBLIC;

  GRANT CONNECT ON DATABASE "${POSTGRES_DB}" TO "${APP_USER}";
  GRANT USAGE ON SCHEMA public TO "${APP_USER}";
  GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO "${APP_USER}";
  GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO "${APP_USER}";

  ALTER DEFAULT PRIVILEGES FOR ROLE "${POSTGRES_USER}" IN SCHEMA public
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO "${APP_USER}";
  ALTER DEFAULT PRIVILEGES FOR ROLE "${POSTGRES_USER}" IN SCHEMA public
    GRANT USAGE, SELECT ON SEQUENCES TO "${APP_USER}";
EOSQL
