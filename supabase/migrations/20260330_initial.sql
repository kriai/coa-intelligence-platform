-- CoA Intelligence Platform — Initial Schema

create table if not exists sessions (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Untitled Session',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists accounts (
  id uuid primary key default gen_random_uuid(),
  session_id uuid references sessions(id) on delete cascade,
  data jsonb not null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Unique constraint: one accounts row per session
create unique index if not exists accounts_session_unique on accounts(session_id);

create table if not exists history (
  id uuid primary key default gen_random_uuid(),
  session_id uuid references sessions(id) on delete cascade,
  action_type text not null,
  description text not null,
  snapshot jsonb not null,
  created_at timestamptz default now()
);

create table if not exists snapshots (
  id uuid primary key default gen_random_uuid(),
  session_id uuid references sessions(id) on delete cascade,
  name text not null,
  data jsonb not null,
  created_at timestamptz default now()
);

-- Storage bucket (run via Supabase dashboard or CLI, not SQL)
-- insert into storage.buckets (id, name, public) values ('coa-uploads', 'coa-uploads', false);
