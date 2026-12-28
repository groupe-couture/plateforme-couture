-- Keep recoverable roster snapshots outside the Data API.
create table gc_private.montreal_employee_duplicates (
 document_id text primary key, original_id text not null,
 data jsonb not null, updated_at timestamptz not null,
 archived_at timestamptz not null default now(),
 check (nullif(data->>'uid','') is null and document_id<>original_id)
);
alter table gc_private.montreal_employee_duplicates enable row level security;
revoke all on gc_private.montreal_employee_duplicates from public, anon, authenticated;
