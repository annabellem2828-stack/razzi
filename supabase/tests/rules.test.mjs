// Applies the migrations to an in-memory Postgres (PGlite) with stand-ins for
// Supabase auth and storage, then checks the app rules as different users.
// Run: npm run test:db
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
const db = new PGlite();
const migrationsDir = new URL("../migrations/", import.meta.url);
const migration = fs.readdirSync(migrationsDir).sort().map((f) => fs.readFileSync(new URL(f, migrationsDir), "utf8")).join("\n");
await db.exec(`
create role authenticated; create role anon; create role service_role;
create schema auth; create schema storage;
create table auth.users (id uuid primary key, email text);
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
let failures = 0;
const isErr = (v) => typeof v === 'string' && v.startsWith('ERR');
/** ok: the call must succeed (and, if given, match `want` as JSON); fails: it must error or change nothing. */
function ok(label, v, want) {
  const pass = !isErr(v) && (want === undefined || JSON.stringify(v) === JSON.stringify(want));
  report(label, v, pass);
}
function fails(label, v) { report(label, v, isErr(v) || (Array.isArray(v) && v.length === 0)); }
function report(label, v, pass) {
  if (!pass) failures++;
  console.log((pass ? 'PASS ' : 'FAIL ') + label.padEnd(52), JSON.stringify(v));
}
const follow = (a, b) => as(a, `insert into follows(follower_id,followee_id) values ($1,$2) returning status`, [a, b]);
const accept = (followee, follower) => as(followee, `update follows set status='accepted' where follower_id=$1 and followee_id=$2 returning status`, [follower, followee]);

for (const [u,n] of [[A,'anne'],[B,'bob'],[C,'cat']]) ok('create profile ' + n, await as(u, `insert into profiles(id,username) values ($1,$2) returning username`, [u,n]), [{ username: n }]);
fails('bad username rejected', await as(A, `update profiles set username='No Spaces' where id=$1`, [A]));
fails('cannot create profile for someone else', await as(A, `insert into profiles(id,username) values ($1,'imposter')`, [C]));

ok('B makes account private', await as(B, `update profiles set is_private=true where id=$1 returning is_private`, [B]), [{ is_private: true }]);
ok('A asks to follow private B: pending', await follow(A, B), [{ status: 'pending' }]);
fails('A cannot accept own request', await as(A, `update follows set status='accepted' where follower_id=$1 returning status`, [A]));
fails('cannot make C follow B', await as(A, `insert into follows(follower_id,followee_id) values ($1,$2)`, [C, B]));
ok('accepted status sent for private B becomes pending', await as(C, `insert into follows(follower_id,followee_id,status) values ($1,$2,'accepted') returning status`, [C, B]), [{ status: 'pending' }]);
await as(C, `delete from follows where follower_id=$1`, [C]);

const h = (c) => c.repeat(64);
async function upload(path) { await db.exec(`insert into storage.objects(bucket_id,name) values ('photos','${path}')`); }
const submit = `select submit_photo($1,$2,$3,$4::timestamptz,$5::uuid[]) as id`;
const submitWithCaption = `select submit_photo($1,$2,$3,$4::timestamptz,$5::uuid[],$6) as id`;
const now = () => new Date().toISOString();
await upload(`${A}/p1.jpg`);
fails('A cannot snap B before B accepts', await as(A, submit, [`${A}/p1.jpg`, h('a'), 'razzi_camera', now(), [B]]));
ok('B accepts A', await accept(B, A), [{ status: 'accepted' }]);
fails('B cannot snap A (A never accepted B)', await as(B, submit, [`${A}/p1.jpg`, h('a'), 'razzi_camera', now(), [A]]));
const p1r = await as(A, submit, [`${A}/p1.jpg`, h('a'), 'razzi_camera', now(), [B]]);
ok('A snaps B (fresh photo)', p1r);
const p1 = p1r[0]?.id;

await upload(`${A}/p2.jpg`);
fails('6-minute-old photo rejected', await as(A, submit, [`${A}/p2.jpg`, h('b'), 'camera_roll', new Date(Date.now()-6*60e3).toISOString(), [B]]));
ok('4-minute-old photo accepted', await as(A, submit, [`${A}/p2.jpg`, h('b'), 'camera_roll', new Date(Date.now()-4*60e3).toISOString(), [B]]));
await upload(`${A}/p3.jpg`);
fails('future photo rejected', await as(A, submit, [`${A}/p3.jpg`, h('c'), 'camera_roll', new Date(Date.now()+5*60e3).toISOString(), [B]]));
fails('duplicate photo rejected', await as(A, submit, [`${A}/p3.jpg`, h('a'), 'camera_roll', now(), [B]]));
fails('tagging a non-follower rejected', await as(A, submit, [`${A}/p3.jpg`, h('c'), 'camera_roll', now(), [C]]));
fails('tagging yourself rejected', await as(A, submit, [`${A}/p3.jpg`, h('c'), 'camera_roll', now(), [A]]));
fails('upload in someone else\'s folder rejected', await as(A, submit, [`${B}/x.jpg`, h('c'), 'camera_roll', now(), [B]]));
fails('photo not uploaded rejected', await as(A, submit, [`${A}/nope.jpg`, h('c'), 'camera_roll', now(), [B]]));
fails('direct insert into photos blocked', await as(A, `insert into photos(photographer_id,storage_path,sha256,source,taken_at) values ($1,'x','${h('d')}','razzi_camera',now())`, [A]));

ok('C (stranger) sees no photos', await as(C, `select count(*)::int n from photos`), [{ n: 0 }]);
ok('B sees the pending tag', await as(B, `select status from photo_subjects where photo_id=$1`, [p1]), [{ status: 'pending' }]);
fails('B cannot update tag status directly', await as(B, `update photo_subjects set status='approved' returning status`));
fails('A cannot approve on B\'s behalf', await as(A, `select decide_photo($1,'approved')`, [p1]));
ok('B approves', await as(B, `select decide_photo($1,'approved') as r`, [p1]), [{ r: null }]);
fails('B cannot decide twice', await as(B, `select decide_photo($1,'approved')`, [p1]));

ok('C asks to follow private B', await follow(C, B), [{ status: 'pending' }]);
ok('pending follower C still sees nothing', await as(C, `select count(*)::int n from photos`), [{ n: 0 }]);
await accept(B, C);
ok('C (follows B) sees B\'s approved photo', await as(C, `select count(*)::int n from photo_subjects where status='approved'`), [{ n: 1 }]);
ok('C can read that image file', await as(C, `select count(*)::int n from storage.objects where name=$1`, [`${A}/p1.jpg`]), [{ n: 1 }]);
ok('C can like it', await as(C, `insert into likes(photo_id,user_id) values ($1,$2) returning 1 as x`, [p1, C]), [{ x: 1 }]);
await as(C, `delete from follows where follower_id=$1`, [C]);
ok('C unfollows B: photo hidden again', await as(C, `select count(*)::int n from photos`), [{ n: 0 }]);
ok('following public A is instant', await follow(C, A), [{ status: 'accepted' }]);
ok('C follows A: sees "taken by A" photo', await as(C, `select count(*)::int n from photos where id=$1`, [p1]), [{ n: 1 }]);
ok('pending photo p2 not shown to A\'s followers', await as(C, `select count(*)::int n from photos where photographer_id=$1`, [A]), [{ n: 1 }]);

ok('B removes p1 from profile; the file is kept', await as(B, `select decide_photo($1,'removed') as path`, [p1]), [{ path: null }]);
ok('C no longer sees p1', await as(C, `select count(*)::int n from photos where id=$1`, [p1]), [{ n: 0 }]);
ok('B still sees it in removed posts', await as(B, `select count(*)::int n from photo_subjects where photo_id=$1 and subject_id=$2 and status='removed'`, [p1, B]), [{ n: 1 }]);
ok('B can still load the removed file', await as(B, `select count(*)::int n from storage.objects where name=$1`, [`${A}/p1.jpg`]), [{ n: 1 }]);
fails('C cannot restore B\'s photo', await as(C, `select restore_photo($1)`, [p1]));
ok('B puts p1 back', await as(B, `select 1 as x from (select restore_photo($1)) t`, [p1]), [{ x: 1 }]);
ok('C sees p1 again', await as(C, `select count(*)::int n from photos where id=$1`, [p1]), [{ n: 1 }]);
fails('cannot restore a photo that is not removed', await as(B, `select restore_photo($1)`, [p1]));
ok('B removes p1 again', await as(B, `select decide_photo($1,'removed') as path`, [p1]), [{ path: null }]);
fails('C may not delete A\'s files', await as(C, `delete from storage.objects where name=$1 returning name`, [`${A}/p2.jpg`]));

const p2 = (await db.query(`select id from photos where storage_path=$1`, [`${A}/p2.jpg`])).rows[0].id;
ok('B declines p2, gets file path', await as(B, `select decide_photo($1,'declined') as path`, [p2]), [{ path: `${A}/p2.jpg` }]);

await db.exec(`insert into storage.objects(bucket_id,name) values ('avatars','${B}/me.jpg')`);
ok('B sets own profile picture and bio', await as(B, `update profiles set avatar_path=$1, bio='hi' where id=$2 returning bio`, [`${B}/me.jpg`, B]), [{ bio: 'hi' }]);
fails('profile picture must be in your own folder', await as(B, `update profiles set avatar_path=$1 where id=$2 returning id`, [`${A}/x.jpg`, B]));
ok('C can see profile pictures', await as(C, `select count(*)::int n from storage.objects where bucket_id='avatars'`), [{ n: 1 }]);
fails('C cannot upload into B\'s avatar folder', await as(C, `insert into storage.objects(bucket_id,name) values ('avatars',$1) returning name`, [`${B}/evil.jpg`]));
fails('C cannot delete B\'s profile picture', await as(C, `delete from storage.objects where bucket_id='avatars' and name=$1 returning name`, [`${B}/me.jpg`]));
ok('B stats', await as(C, `select * from profile_stats($1)`, [B]), [{ photos_of: 0, followers: 1, following: 0, photos_taken: 0 }]);
ok('A stats', await as(C, `select * from profile_stats($1)`, [A]), [{ photos_of: 0, followers: 1, following: 1, photos_taken: 0 }]);

ok('layout 2 saved', await as(B, `update profiles set profile_layout=2 where id=$1 returning profile_layout`, [B]), [{ profile_layout: 2 }]);
fails('layout 5 rejected', await as(B, `update profiles set profile_layout=5 where id=$1`, [B]));

await as(C, `delete from follows where follower_id=$1 and followee_id=$2`, [C, B]);
await follow(C, B);
ok('B goes public: waiting request accepted', await as(B, `update profiles set is_private=false where id=$1 returning is_private`, [B]), [{ is_private: false }]);
ok('C now follows B', await as(C, `select status from follows where follower_id=$1 and followee_id=$2`, [C, B]), [{ status: 'accepted' }]);
await upload(`${A}/p5.jpg`);
const p5 = (await as(A, submitWithCaption, [`${A}/p5.jpg`, h('9'), 'razzi_camera', now(), [B], '  caught mid-laugh  ']))[0].id;
ok('caption saved, trimmed', await as(A, `select caption from photos where id=$1`, [p5]), [{ caption: 'caught mid-laugh' }]);
fails('cannot comment before the photo is approved', await as(A, `insert into comments(photo_id,user_id,body) values ($1,$2,'hi') returning id`, [p5, A]));
fails('cannot like before the photo is approved', await as(A, `insert into likes(photo_id,user_id) values ($1,$2) returning 1 as x`, [p5, A]));
await as(B, `select decide_photo($1,'approved')`, [p5]);
ok('follower C comments', await as(C, `insert into comments(photo_id,user_id,body) values ($1,$2,'so you') returning body`, [p5, C]), [{ body: 'so you' }]);
fails('cannot comment as someone else', await as(C, `insert into comments(photo_id,user_id,body) values ($1,$2,'fake') returning id`, [p5, B]));
fails('empty comment rejected', await as(C, `insert into comments(photo_id,user_id,body) values ($1,$2,'   ') returning id`, [p5, C]));
ok('A sees the comment', await as(A, `select count(*)::int n from comments where photo_id=$1`, [p5]), [{ n: 1 }]);
ok('B (in the photo) deletes C\'s comment', await as(B, `delete from comments where photo_id=$1 returning body`, [p5]), [{ body: 'so you' }]);
ok('C likes the live photo', await as(C, `insert into likes(photo_id,user_id) values ($1,$2) returning 1 as x`, [p5, C]), [{ x: 1 }]);
// "You & them" counts and chat. Right now: C follows B, p5 (A snapped B) is approved.
ok('B sees A snapped them once (live, approved)', await as(B, `select they_snapped_me, i_snapped_them from relationship_stats($1)`, [A]),
   [{ they_snapped_me: (await as(B, `select count(*)::int n from photo_subjects s join photos p on p.id=s.photo_id where s.subject_id=$1 and p.photographer_id=$2 and s.status='approved' and p.deleted_at is null`, [B, A]))[0].n, i_snapped_them: 0 }]);
ok('A sees the same from the other side', await as(A, `select i_snapped_them > 0 as yes from relationship_stats($1)`, [B]), [{ yes: true }]);
ok('C messages B (C follows B)', await as(C, `insert into messages(sender_id,recipient_id,body) values ($1,$2,'hey') returning body`, [C, B]), [{ body: 'hey' }]);
ok('B replies to C (C follows B)', await as(B, `insert into messages(sender_id,recipient_id,body) values ($1,$2,'hi back') returning body`, [B, C]), [{ body: 'hi back' }]);
fails('cannot send as someone else', await as(C, `insert into messages(sender_id,recipient_id,body) values ($1,$2,'fake') returning id`, [B, C]));
fails('empty message rejected', await as(C, `insert into messages(sender_id,recipient_id,body) values ($1,$2,'  ') returning id`, [C, B]));
fails('A cannot read the B and C chat', await as(A, `select body from messages where $1 in (sender_id, recipient_id)`, [C]));
ok('C chat list shows B, newest first', await as(C, `select other_id, body, from_me from my_chats()`), [{ other_id: B, body: 'hi back', from_me: false }]);
ok('B\'s reply is unread for C', await as(C, `select unread from my_chats() where other_id=$1`, [B]), [{ unread: true }]);
ok('C opens the chat', await as(C, `select mark_chat_read($1)`, [B]));
ok('now it\'s read', await as(C, `select unread from my_chats() where other_id=$1`, [B]), [{ unread: false }]);
fails('cannot read someone else\'s read markers', await as(A, `select * from chat_reads where user_id=$1`, [C]));
await as(A, `delete from follows where follower_id=$1 and followee_id=$2`, [A, C]);
await as(C, `delete from follows where follower_id=$1 and followee_id=$2`, [C, A]);
fails('no chat with C before A and C are friends', await as(A, `select other_id from my_chats() where other_id=$1`, [C]));
await follow(A, C); await follow(C, A);
await as(C, `update follows set status='accepted' where follower_id=$1 and followee_id=$2`, [A, C]);
await as(A, `update follows set status='accepted' where follower_id=$1 and followee_id=$2`, [C, A]);
ok('new friends get an empty chat that isn\'t unread', await as(A, `select body, unread from my_chats() where other_id=$1`, [C]), [{ body: null, unread: false }]);
fails('B cannot unsend C\'s message', await as(B, `delete from messages where sender_id=$1 returning id`, [C]));
ok('C unsends own message', await as(C, `delete from messages where sender_id=$1 returning body`, [C]), [{ body: 'hey' }]);
await as(A, `insert into messages(sender_id,recipient_id,body) values ($1,$2,'before block')`, [A, B]);
ok('search by username prefix', await as(A, `select username from search_profiles('bo')`), [{ username: 'bob' }]);
ok('search with @ works', await as(A, `select username from search_profiles('@ca')`), [{ username: 'cat' }]);
ok('search leaves out yourself', await as(A, `select count(*)::int n from search_profiles('anne')`), [{ n: 0 }]);
ok('% is not a wildcard', await as(A, `select count(*)::int n from search_profiles('%')`), [{ n: 0 }]);
await as(B, `update profiles set display_name='Bobby Tables' where id=$1`, [B]);
ok('search by name, any case', await as(C, `select username from search_profiles('tab')`), [{ username: 'bob' }]);
// Saves. Right now p5 (A snapped B, caption "caught mid-laugh") is approved and C follows B.
ok('C saves a post', await as(C, `insert into saves(user_id,photo_id) values ($1,$2) returning 1 as x`, [C, p5]), [{ x: 1 }]);
ok('only C sees C\'s saves', await as(B, `select count(*)::int n from saves where user_id=$1`, [C]), [{ n: 0 }]);
fails('cannot save for someone else', await as(C, `insert into saves(user_id,photo_id) values ($1,$2) returning 1 as x`, [B, p5]));
ok('C unsaves', await as(C, `delete from saves where user_id=$1 and photo_id=$2 returning 1 as x`, [C, p5]), [{ x: 1 }]);
// Add without caption, and decline notices.
await upload(`${A}/p6.jpg`);
const p6 = (await as(A, submitWithCaption, [`${A}/p6.jpg`, h('6'), 'razzi_camera', now(), [B], 'messy hair day']))[0].id;
ok('B adds it without the caption', await as(B, `select approve_photo($1, true)`, [p6]));
ok('caption hidden for B', await as(A, `select hide_caption, status from photo_subjects where photo_id=$1`, [p6]), [{ hide_caption: true, status: 'approved' }]);
fails('approve_photo only works once', await as(B, `select approve_photo($1, false) as x`, [p6]));
await upload(`${A}/p7.jpg`);
const p7 = (await as(A, submit, [`${A}/p7.jpg`, 'ab'.repeat(32), 'razzi_camera', now(), [B]]))[0].id;
await as(B, `select decide_photo($1,'declined')`, [p7]);
ok('A sees B declined A\'s razzi', await as(A, `select photographer_id, subject_id from razzi_declines() where photo_id=$1`, [p7]), [{ photographer_id: A, subject_id: B }]);
ok('B sees it too, in the chat with A', await as(B, `select count(*)::int n from razzi_declines($1) where photo_id=$2`, [A, p7]), [{ n: 1 }]);
ok('C (not involved) sees nothing', await as(C, `select count(*)::int n from razzi_declines() where photo_id=$1`, [p7]), [{ n: 0 }]);
ok('updates include the decline', await as(A, `select status from razzi_updates() where status='declined' limit 1`), [{ status: 'declined' }]);
ok('A hears when someone adds A\'s razzi', await as(A, `select count(*) > 0 as yes from razzi_updates() where status='approved' and photographer_id=$1`, [A]), [{ yes: true }]);
ok('the person in it gets no approval update', await as(B, `select count(*)::int n from razzi_updates() where status='approved' and subject_id=$1`, [B]), [{ n: 0 }]);
ok('C (not involved) sees no approvals', await as(C, `select count(*)::int n from razzi_updates() where status='approved' and photographer_id<>$1`, [C]), [{ n: 0 }]);
// Creators, brands and Razzin.
const D='00000000-0000-0000-0000-00000000000d';
await db.exec(`insert into auth.users values ('${D}');`);
ok('create profile northwind', await as(D, `insert into profiles(id,username) values ($1,'northwind') returning username`, [D]), [{ username: 'northwind' }]);
fails('cannot make yourself a brand', await as(D, `update profiles set account_type='brand' where id=$1 returning account_type`, [D]));
await db.exec(`update profiles set account_type='brand' where id='${D}'`); // Razzi verifies and sets it
fails('a brand cannot turn itself back', await as(D, `update profiles set account_type='person' where id=$1 returning account_type`, [D]));
ok('C becomes a creator', await as(C, `update profiles set account_type='creator' where id=$1 returning account_type`, [C]), [{ account_type: 'creator' }]);
fails('a creator cannot be private', await as(C, `update profiles set is_private=true where id=$1 returning is_private`, [C]));
await upload(`${C}/b1.jpg`);
const b1r = await as(C, submit, [`${C}/b1.jpg`, h('d'), 'razzi_camera', now(), [D]]);
ok('C tags the brand without following it', b1r);
const b1 = b1r[0]?.id;
fails('nobody sees it before the brand approves', await as(A, `select id from photos where id=$1`, [b1]));
ok('brand approves', await as(D, `select decide_photo($1,'approved') as x`, [b1]));
ok('A (not following) can see it', await as(A, `select count(*)::int n from photos where id=$1`, [b1]), [{ n: 1 }]);
ok('it shows on A\'s Razzin', await as(A, `select subject_id from razzin_feed() where photo_id=$1`, [b1]), [{ subject_id: D }]);
await upload(`${A}/b2.jpg`);
const E='00000000-0000-0000-0000-00000000000e';
await db.exec(`insert into auth.users values ('${E}');`);
await as(E, `insert into profiles(id,username) values ($1,'evan')`, [E]);
fails('tagging someone you don\'t follow (not a brand) is still blocked', await as(A, submit, [`${A}/b2.jpg`, h('e'), 'razzi_camera', now(), [E]]));
ok('B blocks A', await as(B, `insert into blocks values ($1,$2) returning 1 as x`, [B, A]), [{ x: 1 }]);
ok('follows between A and B are gone', await as(A, `select count(*)::int n from follows where $1 in (follower_id, followee_id) and $2 in (follower_id, followee_id)`, [A, B]), [{ n: 0 }]);
fails('A cannot ask to follow B after block', await follow(A, B));
fails('A cannot message B after block', await as(A, `insert into messages(sender_id,recipient_id,body) values ($1,$2,'hi') returning id`, [A, B]));
ok('blocked chat hidden from B\'s chat list', await as(B, `select count(*)::int n from my_chats() where other_id=$1`, [A]), [{ n: 0 }]);
ok('no "You & them" counts across a block', await as(B, `select count(*)::int n from relationship_stats($1)`, [A]), [{ n: 0 }]);
fails('blocked people left out of search', await as(B, `select username from search_profiles('anne')`));

// Videos: same rules, plus a poster still and a 15-second limit.
const submitVideo = `select submit_photo($1,$2,$3,$4::timestamptz,$5::uuid[],null,'video',$6) as id`;
await upload(`${A}/v1.mp4`);
fails('video without its still rejected', await as(A, submitVideo, [`${A}/v1.mp4`, 'cd'.repeat(32), 'razzi_camera', now(), [B], 9000]));
await upload(`${A}/v1.mp4.jpg`);
fails('6-minute-old video rejected', await as(A, submitVideo, [`${A}/v1.mp4`, 'cd'.repeat(32), 'camera_roll', new Date(Date.now()-6*60e3).toISOString(), [C], 9000]));
fails('unknown media type rejected', await as(A, `select submit_photo($1,$2,$3,$4::timestamptz,$5::uuid[],null,'gif',null) as id`, [`${A}/v1.mp4`, 'cd'.repeat(32), 'razzi_camera', now(), [C]]));
ok('A follows creator C', await as(A, `select status from follows where follower_id=$1 and followee_id=$2`, [A, C]), [{ status: 'accepted' }]);
fails('20-second video rejected', await as(A, submitVideo, [`${A}/v1.mp4`, 'cd'.repeat(32), 'razzi_camera', now(), [C], 20000]));
const v1r = await as(A, submitVideo, [`${A}/v1.mp4`, 'cd'.repeat(32), 'razzi_camera', now(), [C], 9000]);
ok('A sends C a 9-second video', v1r);
const v1 = v1r[0]?.id;
ok('it is stored as a video with its still', await as(A, `select media_type, poster_path, duration_ms from photos where id=$1`, [v1]), [{ media_type: 'video', poster_path: `${A}/v1.mp4.jpg`, duration_ms: 9000 }]);
ok('nobody else can load the still before C approves', await as(E, `select count(*)::int n from storage.objects where name=$1`, [`${A}/v1.mp4.jpg`]), [{ n: 0 }]);
ok('C approves the video', await as(C, `select decide_photo($1,'approved') as r`, [v1]), [{ r: null }]);
await follow(E, C);
ok('after approval, E (following C) can load the video and its still', await as(E, `select count(*)::int n from storage.objects where name in ($1,$2)`, [`${A}/v1.mp4`, `${A}/v1.mp4.jpg`]), [{ n: 2 }]);
fails('direct insert of a video row blocked', await as(A, `insert into photos(photographer_id,storage_path,sha256,source,taken_at,media_type,poster_path,duration_ms) values ($1,'${A}/x.mp4','${h('8')}','razzi_camera',now(),'video','${A}/x.mp4.jpg',1000)`, [A]));

// ---- delete account
fails('people cannot list someone else\'s account files', await as(B, `select * from account_files($1)`, [A]));
fails('people cannot purge photos of someone', await as(B, `select purge_photos_of($1)`, [A]));
{
  // As the service role (no RLS): what goes when C deletes their account.
  const F = '00000000-0000-0000-0000-00000000000f';
  await db.exec(`reset role; insert into auth.users values ('${F}'); insert into profiles(id,username) values ('${F}','fern');
    insert into photos(id,photographer_id,storage_path,sha256,source,taken_at) values
      ('10000000-0000-0000-0000-000000000001','${F}','${F}/solo.jpg','${h('1')}','razzi_camera',now()),
      ('10000000-0000-0000-0000-000000000002','${F}','${F}/group.jpg','${h('2')}','razzi_camera',now()),
      ('10000000-0000-0000-0000-000000000003','${A}','${A}/byA.jpg','${h('3')}','razzi_camera',now());
    insert into photo_subjects(photo_id,subject_id,status) values
      ('10000000-0000-0000-0000-000000000001','${A}','approved'),
      ('10000000-0000-0000-0000-000000000003','${F}','approved');
    insert into storage.objects(bucket_id,name) values ('avatars','${F}/me.jpg');`);
  const files = (await db.query(`select bucket, path from account_files($1) order by 1,2`, [F])).rows;
  ok('account files: what they took, solo photos of them, avatar', files,
    [{ bucket: 'avatars', path: `${F}/me.jpg` }, { bucket: 'photos', path: `${A}/byA.jpg` }, { bucket: 'photos', path: `${F}/group.jpg` }, { bucket: 'photos', path: `${F}/solo.jpg` }]);
  await db.query(`select purge_photos_of($1)`, [F]);
  await db.exec(`delete from auth.users where id='${F}'`);
  ok('after delete: their photos and solo photos of them are gone', (await db.query(`select count(*)::int n from photos where id in ('10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000003')`)).rows, [{ n: 0 }]);
  ok('after delete: their profile is gone', (await db.query(`select count(*)::int n from profiles where id=$1`, [F])).rows, [{ n: 0 }]);
}

// ---- rolls, film look, chat razzis
{
  const r1 = await as(A, `insert into rolls(owner_id,name,camera) values ($1,'seoul','Contax T2') returning id`, [A]);
  ok('A makes a roll', r1);
  const roll = r1[0]?.id;
  fails('A cannot make a roll for B', await as(A, `insert into rolls(owner_id,name) values ($1,'x')`, [B]));
  ok('A adds a photo to the roll', await as(A, `insert into roll_photos(roll_id,storage_path) values ($1,$2) returning position`, [roll, `${A}/rolls/r1.jpg`]), [{ position: 0 }]);
  fails('roll photos must sit in your rolls folder', await as(A, `insert into roll_photos(roll_id,storage_path) values ($1,$2)`, [roll, `${A}/x.jpg`]));
  fails('B cannot add to A\'s roll', await as(B, `insert into roll_photos(roll_id,storage_path) values ($1,$2)`, [roll, `${B}/rolls/x.jpg`]));
  await as(C, `delete from follows where follower_id=$1 and followee_id=$2`, [C, A]);
  fails('C (not following A) cannot see the roll', await as(C, `select id from rolls where id=$1`, [roll]));
  fails('C (not following A) cannot see its photos', await as(C, `select id from roll_photos where roll_id=$1`, [roll]));
  await follow(C, A);
  ok('C follows A, now sees the roll', await as(C, `select name from rolls where id=$1`, [roll]), [{ name: 'seoul' }]);
  ok('C sees it in rolls_feed, unopened', await as(C, `select name, opened, photo_count from rolls_feed()`), [{ name: 'seoul', opened: false, photo_count: 1 }]);
  ok('C opens it', await as(C, `insert into roll_opens(user_id,roll_id) values ($1,$2) returning roll_id`, [C, roll]));
  ok('rolls_feed shows it opened', await as(C, `select opened from rolls_feed()`), [{ opened: true }]);
  ok('A moves the roll on their profile', await as(A, `update rolls set grid_slot=4 where id=$1 returning grid_slot`, [roll]), [{ grid_slot: 4 }]);
  fails('C cannot move A\'s roll', await as(C, `update rolls set grid_slot=0 where id=$1 returning id`, [roll]));
  fails('a slot cannot be negative', await as(A, `update rolls set grid_slot=-1 where id=$1`, [roll]));
  ok('A adds a muted video to the roll', await as(A, `insert into roll_photos(roll_id,storage_path,media_type,poster_path) values ($1,$2,'video',$3) returning media_type`, [roll, `${A}/rolls/v1.mp4`, `${A}/rolls/v1.mp4.jpg`]), [{ media_type: 'video' }]);
  fails('a roll video needs a poster', await as(A, `insert into roll_photos(roll_id,storage_path,media_type) values ($1,$2,'video')`, [roll, `${A}/rolls/v2.mp4`]));
  fails('a roll video poster must sit in your rolls folder', await as(A, `insert into roll_photos(roll_id,storage_path,media_type,poster_path) values ($1,$2,'video',$3)`, [roll, `${A}/rolls/v3.mp4`, `${A}/v3.jpg`]));
  ok('rolls_feed covers use the video poster', await as(C, `select cover_paths from rolls_feed()`), [{ cover_paths: [`${A}/rolls/r1.jpg`, `${A}/rolls/v1.mp4.jpg`] }]);
  await as(A, `delete from roll_photos where storage_path=$1`, [`${A}/rolls/v1.mp4`]);
  ok('A sees own roll photo file rule', await as(C, `select count(*)::int n from roll_photos where roll_id=$1`, [roll]), [{ n: 1 }]);
  const between = async (x, y) => (await db.query(`select count(*)::int n from photo_subjects s join photos p on p.id=s.photo_id where (p.photographer_id=$1 and s.subject_id=$2) or (p.photographer_id=$2 and s.subject_id=$1)`, [x, y])).rows[0].n;
  const blockedAB = (await db.query(`select blocked_between($1,$2) b`, [A, B])).rows[0].b;
  ok('chat_razzis A<->B matches the razzis between them', await as(A, `select count(*)::int n from chat_razzis($1)`, [B]), [{ n: blockedAB ? 0 : Math.min(60, await between(A, B)) }]);
  ok('chat_razzis A<->C matches the razzis between them', await as(A, `select count(*)::int n from chat_razzis($1)`, [C]), [{ n: Math.min(60, await between(A, C)) }]);
  await upload(`${A}/f1.jpg`);
  const f1r = await as(A, submit, [`${A}/f1.jpg`, h('f'), 'razzi_camera', now(), [C]]);
  const f1 = f1r[0]?.id;
  ok('A gives a fresh razzi the film look', await as(A, `select set_photo_filter($1,'film')`, [f1]));
  fails('C cannot change the look of A\'s photo', await as(C, `select set_photo_filter($1,null)`, [f1]));
  ok('A posts a fresh razzi without sound', await as(A, `select set_photo_silent($1,true)`, [f1]));
  fails('C cannot change the sound on A\'s razzi', await as(C, `select set_photo_silent($1,false)`, [f1]));
  await as(C, `select decide_photo($1,'approved')`, [f1]);
  fails('look cannot change after it was decided', await as(A, `select set_photo_filter($1,null)`, [f1]));
  fails('sound cannot change after it was decided', await as(A, `select set_photo_silent($1,false)`, [f1]));
}

// ---- find friends from contacts
{
  await db.exec(`update auth.users set email = 'Bee@Example.com' where id = '${C}'`);
  const crypto = await import('node:crypto');
  const hash = (e) => crypto.createHash('sha256').update(e.trim().toLowerCase()).digest('hex');
  ok('contacts: a matching email hash finds the person', await as(A, `select id from match_contacts($1)`, [[hash(' bee@example.com'), hash('nobody@x.com')]]), [{ id: C }]);
  ok('contacts: no match, no one', await as(A, `select id from match_contacts($1)`, [[hash('nobody@x.com')]]), []);
  ok('contacts: you never find yourself', await as(C, `select id from match_contacts($1)`, [[hash('bee@example.com')]]), []);
  ok('contacts: empty list returns nothing', await as(A, `select id from match_contacts('{}')`), []);
}
// ---- function access
{
  await db.exec(`reset role; set role anon;`);
  let r; try { r = (await db.query(`select search_profiles('a')`)).rows; } catch (e) { r = 'ERR: ' + e.message; }
  await db.exec('reset role');
  fails('signed-out visitors cannot call functions', r);
}
ok('signed-in users can still call functions', await as(A, `select count(*)::int n from search_profiles('b')`));
// Push tokens
const tok = 'ExponentPushToken[abc123]';
ok('A registers push token', await as(A, `select register_push_token($1)`, [tok]));
ok('A sees own token', await as(A, `select user_id from push_tokens`), [{ user_id: A }]);
fails('B cannot see A token', await as(B, `select * from push_tokens`));
fails('bad token rejected', await as(A, `select register_push_token('nope')`));
fails('cannot insert token directly', await as(B, `insert into push_tokens(token,user_id) values ('ExponentPushToken[x]',$1)`, [A]));
ok('token moves to B when B signs in on that phone', await as(B, `select register_push_token($1)`, [tok]));
ok('B now owns it', await as(B, `select user_id from push_tokens`), [{ user_id: B }]);
fails('A no longer sees it', await as(A, `select * from push_tokens`));
fails('users cannot call send_push', await as(A, `select send_push($1,'hi','x','/')`, [B]));
ok('B deletes own token', await as(B, `delete from push_tokens where token=$1 returning token`, [tok]), [{ token: tok }]);

// Razzin recommends public people too, ranked by mutual friends. Private people never show.
{
  const [F, G, H, P] = ['f', '1', '2', '3'].map((c) => '00000000-0000-0000-0000-00000000000' + c);
  await db.exec(`insert into auth.users values ('${F}'),('${G}'),('${H}'),('${P}');
    insert into profiles(id,username) values ('${F}','fern'),('${G}','gus'),('${H}','hana');
    insert into profiles(id,username,is_private) values ('${P}','priv',true);
    insert into follows values ('${H}','${G}','accepted'),('${G}','${F}','accepted'),('${G}','${P}','accepted');
    insert into photos(id,photographer_id,storage_path,sha256,source,taken_at) values
      ('00000000-0000-0000-0000-0000000000f1','${G}','${G}/f1.jpg','${'f1'.repeat(32)}','razzi_camera',now()),
      ('00000000-0000-0000-0000-0000000000f2','${G}','${G}/p1.jpg','${'f2'.repeat(32)}','razzi_camera',now());
    insert into photo_subjects(photo_id,subject_id,status) values
      ('00000000-0000-0000-0000-0000000000f1','${F}','approved'),('00000000-0000-0000-0000-0000000000f2','${P}','approved');`);
  ok('H (not following fern) can see fern\'s public razzi', await as(H, `select count(*)::int n from photos where id='00000000-0000-0000-0000-0000000000f1'`), [{ n: 1 }]);
  ok('fern (public, friend of a friend) shows first on H\'s Razzin', await as(H, `select subject_id from razzin_feed() limit 1`), [{ subject_id: F }]);
  ok('a private account never shows on Razzin', await as(H, `select count(*)::int n from razzin_feed() where subject_id=$1`, [P]), [{ n: 0 }]);
  ok('nor can strangers see its razzis', await as(F, `select count(*)::int n from photos where id='00000000-0000-0000-0000-0000000000f2'`), [{ n: 0 }]);
}

console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
