// Supabase Edge Function: deletes the signed-in person's account.
// Deploy: Supabase dashboard > Edge Functions > Deploy a new function, name it
// "delete-account" and paste this file. SUPABASE_URL and
// SUPABASE_SERVICE_ROLE_KEY are set for you.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });

  // Who is asking: only ever the signed-in person's own account.
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: who, error: whoError } = await admin.auth.getUser(token);
  if (whoError || !who.user) return json({ error: 'Please sign in again.' }, 401);
  const userId = who.user.id;

  // 1. Remove their files.
  const { data: files, error: filesError } = await admin.rpc('account_files', { p_user: userId });
  if (filesError) return json({ error: filesError.message }, 500);
  const byBucket = new Map<string, string[]>();
  for (const f of (files ?? []) as { bucket: string; path: string }[]) {
    byBucket.set(f.bucket, [...(byBucket.get(f.bucket) ?? []), f.path]);
  }
  for (const [bucket, paths] of byBucket) {
    for (let i = 0; i < paths.length; i += 100) {
      const { error } = await admin.storage.from(bucket).remove(paths.slice(i, i + 100));
      if (error) return json({ error: error.message }, 500);
    }
  }

  // 2. Photos of them that nobody else is in.
  const { error: purgeError } = await admin.rpc('purge_photos_of', { p_user: userId });
  if (purgeError) return json({ error: purgeError.message }, 500);

  // 3. The account itself; the database removes everything linked to it.
  const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
  if (deleteError) return json({ error: deleteError.message }, 500);

  return json({ deleted: true });
});
