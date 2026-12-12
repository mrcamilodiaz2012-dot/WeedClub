import { createClient } from '@/utils/supabase/server';

export async function getDirectoryAccess() {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return { supabase, user, isAdmin: user?.app_metadata?.weedclub_role === 'directory_admin' };
}
