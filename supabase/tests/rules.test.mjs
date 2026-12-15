// Applies the migrations to an in-memory Postgres (PGlite) with stand-ins for
// Supabase auth and storage, then checks the app rules as different users.
// Run: npm run test:db
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
const db = new PGlite();
const migrationsDir = new URL("../migrations/", import.meta.url);
const migration = fs.readdirSync(migrationsDir).sort().map((f) => fs.readFileSync(new URL(f, migrationsDir), "utf8")).join("\n");
await db.exec(`
create role authenticated; create role anon;
create schema auth; create schema storage;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true),'')::uuid $$;
create table storage.buckets (id text primary key, name text, public bool, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text, owner uuid);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1] $$;
grant usage on schema public, auth, storage to authenticated;
grant all on all tables in schema storage to authenticated;
alter default privileges in schema public grant all on tables to authenticated;
alter default privileges in schema public grant execute on functions to authenticated;
`);
await db.exec(migration);
console.log('migration applied');
const A='00000000-0000-0000-0000-00000000000a', B='00000000-0000-0000-0000-00000000000b', C='00000000-0000-0000-0000-00000000000c';
await db.exec(`insert into auth.users values ('${A}'),('${B}'),('${C}');`);
async function as(uid, sql, params=[]) {
  await db.exec(`reset role; select set_config('test.uid','${uid}',false); set role authenticated;`);
  try { const r = await db.query(sql, params); return r.rows; }
  catch (e) { return 'ERR: ' + e.message; }
  finally { await db.exec('reset role'); }
}
const log = (label, v) => console.log(label.padEnd(48), JSON.stringify(v));
for (const [u,n] of [[A,'anne'],[B,'bob'],[C,'cat']]) log('profile '+n, await as(u, `insert into profiles(id,username) values ($1,$2) returning username`, [u,n]));
log('bad username', await as(A, `update profiles set username='No Spaces' where id=$1`, [A]));
log('A requests B', await as(A, `insert into friendships(requester_id,addressee_id) values ($1,$2) returning status`, [A,B]));
log('A tries to self-accept', await as(A, `update friendships set status='accepted' where requester_id=$1 returning status`, [A]));
log('B accepts', await as(B, `update friendships set status='accepted' where requester_id=$1 and addressee_id=$2 returning status`, [A,B]));
log('B duplicate reverse request', await as(B, `insert into friendships(requester_id,addressee_id) values ($1,$2)`, [B,A]));
const h = (c) => c.repeat(64);
async function upload(uid, path) { await db.exec(`insert into storage.objects(bucket_id,name) values ('photos','${path}')`); }
await upload(A, `${A}/p1.jpg`);
const submit = `select submit_photo($1,$2,$3,$4::timestamptz,$5::uuid[]) as id`;
log('fresh photo of B', await as(A, submit, [`${A}/p1.jpg`, h('a'), 'razzi_camera', new Date().toISOString(), [B]]));
await upload(A, `${A}/p2.jpg`);
log('6-min-old photo rejected', await as(A, submit, [`${A}/p2.jpg`, h('b'), 'camera_roll', new Date(Date.now()-6*60e3).toISOString(), [B]]));
log('future photo rejected', await as(A, submit, [`${A}/p2.jpg`, h('b'), 'camera_roll', new Date(Date.now()+5*60e3).toISOString(), [B]]));
log('duplicate hash rejected', await as(A, submit, [`${A}/p2.jpg`, h('a'), 'camera_roll', new Date().toISOString(), [B]]));
log('non-friend C rejected', await as(A, submit, [`${A}/p2.jpg`, h('c'), 'camera_roll', new Date().toISOString(), [C]]));
log('self-tag rejected', await as(A, submit, [`${A}/p2.jpg`, h('c'), 'camera_roll', new Date().toISOString(), [A]]));
log('other folder rejected', await as(A, submit, [`${B}/x.jpg`, h('c'), 'camera_roll', new Date().toISOString(), [B]]));
log('not uploaded rejected', await as(A, submit, [`${A}/nope.jpg`, h('c'), 'camera_roll', new Date().toISOString(), [B]]));
log('direct insert into photos blocked', await as(A, `insert into photos(photographer_id,storage_path,sha256,source,taken_at) values ($1,'x','${h('d')}','razzi_camera',now())`, [A]));
const pid = (await db.query(`select id from photos limit 1`)).rows[0].id;
log('C (stranger) sees photo?', await as(C, `select count(*)::int n from photos`));
log('B sees pending tag', await as(B, `select status from photo_subjects where subject_id=$1`, [B]));
log('B cannot update status directly', await as(B, `update photo_subjects set status='approved' returning status`));
log('A cannot approve for B', await as(A, `select decide_photo($1,'approved')`, [pid]));
log('B approves', await as(B, `select decide_photo($1,'approved') as r`, [pid]));
log('B can see it on own profile', await as(B, `select status from photo_subjects where subject_id=$1`, [B]));
// C becomes friend of B, should see B's approved photo
await as(C, `insert into friendships(requester_id,addressee_id) values ($1,$2)`, [C,B]);
await as(B, `update friendships set status='accepted' where requester_id=$1`, [C]);
log("C (B's friend) sees B's approved photo", await as(C, `select count(*)::int n from photo_subjects where status='approved'`));
log('C can read the image file', await as(C, `select count(*)::int n from storage.objects`));
log('C likes it', await as(C, `insert into likes(photo_id,user_id) values ($1,$2) returning 1`, [pid, C]));
log('B removes from profile', await as(B, `select decide_photo($1,'removed') as path`, [pid]));
log('C no longer sees it', await as(C, `select count(*)::int n from photos`));
log('B may delete file', await as(B, `delete from storage.objects where name=$1 returning name`, [`${A}/p1.jpg`]));
// decline path
await upload(A, `${A}/p3.jpg`);
const p3 = (await as(A, submit, [`${A}/p3.jpg`, h('e'), 'razzi_camera', new Date().toISOString(), [B]]))[0].id;
log('B declines -> returns path', await as(B, `select decide_photo($1,'declined') as path`, [p3]));
log('B decides twice rejected', await as(B, `select decide_photo($1,'approved')`, [p3]));
log('B sets avatar to declined photo rejected', await as(B, `update profiles set avatar_photo_id=$1 where id=$2`, [p3, B]));
await upload(A, `${A}/p4.jpg`);
const p4 = (await as(A, submit, [`${A}/p4.jpg`, h('f'), 'razzi_camera', new Date().toISOString(), [B]]))[0].id;
log('C cannot set B photo as own avatar', await as(C, `update profiles set avatar_photo_id=$1 where id=$2`, [p4, C]));
log('B avatar before approving rejected', await as(B, `update profiles set avatar_photo_id=$1 where id=$2`, [p4, B]));
await as(B, `select decide_photo($1,'approved')`, [p4]);
log('B sets approved photo as avatar + bio', await as(B, `update profiles set avatar_photo_id=$1, bio='hi' where id=$2 returning bio`, [p4, B]));
log('B stats', await as(C, `select * from profile_stats($1)`, [B]));
log('A stats (photos taken)', await as(C, `select * from profile_stats($1)`, [A]));
await as(B, `select decide_photo($1,'removed')`, [p4]);
log('avatar cleared after removing photo', await as(B, `select avatar_photo_id from profiles where id=$1`, [B]));
log('layout 2 saved', await as(B, `update profiles set profile_layout=2 where id=$1 returning profile_layout`, [B]));
log('layout 5 rejected', await as(B, `update profiles set profile_layout=5 where id=$1`, [B]));
log('B blocks A', await as(B, `insert into blocks values ($1,$2) returning 1`, [B, A]));
log('friendship gone after block', await as(A, `select count(*)::int n from friendships`));
