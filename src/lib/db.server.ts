// Database access. Uses PostgreSQL when DATABASE_URL is set, otherwise an embedded
// PostgreSQL-compatible database stored on disk (DATA_DIR), so the app runs with no setup.
type Row = Record<string, unknown>;

export interface Db {
  query<T = Row>(text: string, params?: unknown[]): Promise<T[]>;
}

const SCHEMA = `
create table if not exists settings (key text primary key, value text not null);
create table if not exists homes (
  id text primary key, name text not null, code_hash text not null,
  session_version int not null default 1, created_at timestamptz not null default now());
create table if not exists members (
  id text primary key, home_id text not null references homes(id) on delete cascade,
  name text not null, color text not null, created_at timestamptz not null default now());
create table if not exists sessions (
  token_hash text primary key, member_id text not null references members(id) on delete cascade,
  session_version int not null, created_at timestamptz not null default now());
create table if not exists invites (
  token_hash text primary key, home_id text not null references homes(id) on delete cascade,
  expires_at timestamptz not null);
create table if not exists sign_in_attempts (
  key text primary key, attempts int not null, window_start timestamptz not null default now());
create table if not exists files (
  id text primary key, home_id text not null references homes(id) on delete cascade,
  name text not null, mime text not null, size int not null, data bytea not null,
  created_by text, created_at timestamptz not null default now());
create table if not exists floorplans (
  id text primary key, home_id text not null references homes(id) on delete cascade,
  file_id text not null, width int not null, height int not null,
  created_at timestamptz not null default now());
create table if not exists floorplan_openings (
  home_id text primary key references homes(id) on delete cascade,
  doors text not null default '[]');
create table if not exists rooms (
  id text primary key, home_id text not null references homes(id) on delete cascade,
  name text not null, color text not null, polygon text,
  created_at timestamptz not null default now());
create table if not exists tasks (
  id text primary key, home_id text not null references homes(id) on delete cascade,
  title text not null, room_id text references rooms(id) on delete set null, file_id text,
  done boolean not null default false, done_at timestamptz,
  created_by text, created_at timestamptz not null default now());
create table if not exists topics (
  id text primary key, home_id text not null references homes(id) on delete cascade,
  title text not null, category text not null, room_id text references rooms(id) on delete set null,
  chosen_proposal_id text, created_by text, created_at timestamptz not null default now());
create table if not exists proposals (
  id text primary key, topic_id text not null references topics(id) on delete cascade,
  title text not null, note text not null default '', url text not null default '',
  price double precision, file_id text, created_by text,
  created_at timestamptz not null default now());
create table if not exists proposal_votes (
  proposal_id text not null references proposals(id) on delete cascade,
  member_id text not null references members(id) on delete cascade,
  primary key (proposal_id, member_id));
create table if not exists comments (
  id text primary key, topic_id text not null references topics(id) on delete cascade,
  body text not null, file_id text, created_by text,
  created_at timestamptz not null default now());
create table if not exists shopping_items (
  id text primary key, home_id text not null references homes(id) on delete cascade,
  name text not null, quantity text not null default '', room_id text references rooms(id) on delete set null,
  store text not null default '', price double precision, url text not null default '',
  note text not null default '', file_id text, bought boolean not null default false,
  bought_at timestamptz, created_by text, created_at timestamptz not null default now());
create table if not exists notification_prefs (
  member_id text not null references members(id) on delete cascade, type text not null,
  enabled boolean not null, primary key (member_id, type));
create table if not exists push_subscriptions (
  endpoint text primary key, member_id text not null references members(id) on delete cascade,
  p256dh text not null, auth text not null, created_at timestamptz not null default now());
alter table tasks add column if not exists sort_order int not null default 0;
alter table tasks add column if not exists group_id text;
create index if not exists tasks_home_order on tasks (home_id, sort_order, created_at);
alter table homes add column if not exists code_lookup text;
alter table homes add column if not exists ai_scans int not null default 0;
alter table homes add column if not exists ai_unlocked boolean not null default false;
create index if not exists homes_code_lookup on homes (code_lookup);
alter table homes add column if not exists ai_extra int not null default 0;
create table if not exists admin_sessions (
  token_hash text primary key, password_version text not null,
  created_at timestamptz not null default now());
create table if not exists ai_codes (
  id text primary key, label text not null, code_lookup text not null unique,
  max_homes int not null, scans int, uses int not null default 0,
  revoked boolean not null default false, created_at timestamptz not null default now());
create table if not exists ai_code_uses (
  code_id text not null references ai_codes(id) on delete cascade,
  home_id text not null references homes(id) on delete cascade,
  primary key (code_id, home_id));
create table if not exists floorplan_design (
  home_id text primary key references homes(id) on delete cascade,
  data text not null default '{}');
`;

function plain(row: Row): Row {
  const out: Row = {};
  for (const [k, v] of Object.entries(row)) {
    out[k] = v instanceof Date ? v.toISOString() : typeof v === "bigint" ? Number(v) : v;
  }
  return out;
}

async function init(): Promise<Db> {
  const url = process.env["DATABASE_URL"];
  if (url) {
    const { default: postgres } = await import("postgres");
    const sql = postgres(url, { max: 5, onnotice: () => {} });
    await sql.unsafe(SCHEMA);
    return {
      async query<T = Row>(text: string, params: unknown[] = []) {
        const rows = await sql.unsafe(text, params as never[]);
        return [...rows].map((r) => plain(r as Row)) as T[];
      },
    };
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const dir = process.env["DATA_DIR"] ?? "/tmp/rom-for-rom-data";
  const pg = new PGlite(dir);
  await pg.exec(SCHEMA);
  return {
    async query<T = Row>(text: string, params: unknown[] = []) {
      const res = await pg.query<Row>(text, params);
      return res.rows.map(plain) as T[];
    },
  };
}

// Kept on globalThis so a dev-server hot reload does not open the database twice.
const holder = globalThis as unknown as { __rfrDb?: Promise<Db> };

export function getDb(): Promise<Db> {
  if (!holder.__rfrDb) {
    holder.__rfrDb = init().catch((err: unknown) => {
      delete holder.__rfrDb;
      throw err;
    });
  }
  return holder.__rfrDb;
}

export async function q<T = Row>(text: string, params: unknown[] = []): Promise<T[]> {
  const db = await getDb();
  return db.query<T>(text, params);
}

export function newId(): string {
  return crypto.randomUUID();
}
