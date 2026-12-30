// Usage: node tools/make-import.mjs backup.json your@email UsernameInBackup output-folder
// Run the files it writes in the SQL Editor, in number order.
import fs from 'fs';
import { createRequire } from 'module';
const { toRows, KEYS } = createRequire(import.meta.url)('../public/services/table-sync.js');
const [file, email, username, out] = process.argv.slice(2);
const b = JSON.parse(fs.readFileSync(file, 'utf8'));
const mine = Object.entries(b.users).find(([, u]) => u.username?.toLowerCase() === username.toLowerCase());
if (!mine) throw new Error('Username not found in backup: ' + username);
b.users[mine[0]] = { ...mine[1], email };

const store = { 'db:meta': b.meta, settings: b.settings, classSubjects: b.classSubjects, teachers: b.teachers, users: b.users, logs: b.logs };
for (const kind of ['students', 'attendance'])
  for (const [term, classes] of Object.entries(b[kind] || {}))
    for (const [ck, value] of Object.entries(classes)) store[`${kind}:${term}:${ck}`] = value;
const rows = toRows(store);

// Schema: the migrations, made safe to run again.
const dir = new URL('../supabase/migrations/', import.meta.url);
const tables = ['docs', 'students', 'scores', 'attendance', 'teachers', 'app_users', 'activity_log', 'app_settings', 'deleted_students'];
const schema = fs.readdirSync(dir).filter(f => /^202612(25|26|27|28|29)/.test(f)).sort().map(f => fs.readFileSync(new URL(f, dir), 'utf8')).join('\n')
  .replace(/create table (?!if not exists)/g, 'create table if not exists ')
  .replace(/^create trigger/gm, 'create or replace trigger')
  .replace(/execute format\('alter publication supabase_realtime add table public\.%I', t\);/,
    "begin execute format('alter publication supabase_realtime add table public.%I', t); exception when duplicate_object then null; end;");

const quote = s => `$bk$${s}$bk$`;
const q = s => `'${s.replace(/'/g, "''")}'`;
const setup = [`begin;
do $$ declare p record; begin
  for p in select policyname, tablename from pg_policies where schemaname='public' and tablename in (${tables.map(q)}) loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename); end loop; end $$;`, schema,
`create table if not exists public.import_staging(t text, n int, j jsonb, primary key(t, n));
alter table public.import_staging enable row level security;
commit;`].join('\n\n');

// Data in pieces small enough for the SQL Editor.
const files = [''];
for (const t in KEYS) {
  let chunk = [], size = 0, n = 0;
  const flush = () => {
    if (!chunk.length) return;
    const sql = `insert into public.import_staging values (${q(t)}, ${n++}, ${quote('[' + chunk.join(',') + ']')}) on conflict (t, n) do update set j=excluded.j;\n`;
    if (files.at(-1).length + sql.length > 400000) files.push('');
    files[files.length - 1] += sql; chunk = []; size = 0;
  };
  for (const row of rows[t].values()) { const s = JSON.stringify(row); if (size + s.length > 250000) flush(); chunk.push(s); size += s.length; }
  flush();
}

const insert = t => `  insert into public.${t} select * from jsonb_populate_recordset(null::public.${t}, (select j from imp where imp.t=${q(t)}))
    on conflict (${KEYS[t]}) do ${{
      students: 'update set ord=excluded.ord, name=excluded.name, gender=excluded.gender, section=excluded.section, data=excluded.data',
      scores: 'update set score=excluded.score, other=excluded.other', attendance: 'update set status=excluded.status, note=excluded.note',
      teachers: 'update set name=excluded.name, user_uid=excluded.user_uid, data=excluded.data',
      app_users: 'update set name=excluded.name, username=excluded.username, email=excluded.email, role=excluded.role, status=excluded.status, data=excluded.data',
      activity_log: 'nothing', app_settings: 'update set value=excluded.value' }[t]};`;

const apply = `begin;
create temp table imp on commit drop as
  select s.t, jsonb_agg(e.v) as j from public.import_staging s, jsonb_array_elements(s.j) e(v) group by s.t;
do $do$
declare me text; old constant text := ${q(mine[0])}; r record;
begin
  if exists(select 1 from public.app_settings where key='backupImported') then raise exception 'This backup was already imported. Nothing changed.'; end if;
  select id::text into me from auth.users where lower(email)=lower(${q(email)});
  if me is null then raise exception 'Create your account in the app with % first, then run this again.', ${q(email)}; end if;
  update imp set j = replace(j::text, old, me)::jsonb;
  delete from public.app_users where uid = me;
  delete from public.teachers where user_uid = me;
${Object.keys(KEYS).map(insert).join('\n')}
  -- Staff who already registered get their old role and teacher link.
  for r in select u.id::text as new_id, a.uid as old_id from auth.users u join public.app_users a on lower(a.email)=lower(u.email)
           where a.uid <> u.id::text and u.email_confirmed_at is not null and not exists(select 1 from auth.users x where x.id::text=a.uid) loop
    delete from public.app_users where uid=r.new_id;
    update public.app_users set uid=r.new_id where uid=r.old_id;
    update public.teachers set user_uid=r.new_id where user_uid=r.old_id;
  end loop;
  insert into public.docs(collection,id,data) values ('username_index', ${q(username.toLowerCase())}, jsonb_build_object('uid', me, 'email', ${q(email)}))
    on conflict (collection,id) do update set data=excluded.data;
  insert into public.app_settings values ('backupImported', to_jsonb(now()));
end $do$;
drop table public.import_staging;
commit;
select (select count(*) from public.students) as pupils, (select count(*) from public.scores) as scores,
  (select count(*) from public.teachers) as teachers, (select count(*) from public.app_users) as accounts;`;

fs.mkdirSync(out, { recursive: true });
[setup, ...files, apply].forEach((sql, i, all) => {
  const name = i === 0 ? 'setup' : i === all.length - 1 ? 'apply' : 'data';
  fs.writeFileSync(`${out}/${i + 1}_${name}.sql`, sql + '\n');
});
