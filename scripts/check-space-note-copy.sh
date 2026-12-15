#!/usr/bin/env bash
# Checks the card-note copy in 20261215130000_space_note_entries.sql (#121).
# pgTAP can't: the notes have to exist before the migration runs. So this resets
# the local database to the migration before it, loads fixture card notes,
# applies the rest and checks where each note went.
#
# Local Supabase only (it resets the database). Needs Docker, not psql: SQL runs
# inside the database container. Ends with a plain reset, so the database is
# left as `supabase db reset` leaves it.
set -euo pipefail

cd "$(dirname "$0")/.."
checks=supabase/migration-checks/space-note-entries
project_id=$(sed -n 's/^project_id = "\(.*\)"$/\1/p' supabase/config.toml)

run_sql() {
  docker exec -i "supabase_db_${project_id}" \
    psql -U postgres -d postgres -v ON_ERROR_STOP=1 -q <"$1"
}

supabase db reset --version 20261215120000
run_sql "$checks/fixture.sql"
supabase migration up
run_sql "$checks/check.sql"
supabase db reset
