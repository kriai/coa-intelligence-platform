import { createClient } from '@supabase/supabase-js';
import type { ConsolidatedAccount, HistoryEntry, Snapshot } from '../types';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

// Client is null-safe: if env vars aren't set, Supabase calls will silently fail
// and the app still works with localStorage-only storage.
export const supabase = supabaseUrl && supabaseAnonKey
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

export function isSupabaseConfigured(): boolean {
  return Boolean(supabase);
}

// ─── Session operations ───────────────────────────────────────────────────────

export async function ensureSession(sessionId: string): Promise<void> {
  if (!supabase) return;
  const { data } = await supabase.from('sessions').select('id').eq('id', sessionId).single();
  if (!data) {
    await supabase.from('sessions').insert({ id: sessionId, name: 'Untitled Session' });
  }
}

export async function saveAccounts(sessionId: string, accounts: ConsolidatedAccount[]): Promise<void> {
  if (!supabase) return;
  await ensureSession(sessionId);
  await supabase.from('accounts').upsert({
    session_id: sessionId,
    data: accounts,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'session_id' });
}

export async function loadAccounts(sessionId: string): Promise<ConsolidatedAccount[] | null> {
  if (!supabase) return null;
  const { data } = await supabase
    .from('accounts')
    .select('data')
    .eq('session_id', sessionId)
    .order('created_at', { ascending: false })
    .limit(1)
    .single();
  return data?.data ?? null;
}

export async function saveHistory(sessionId: string, history: HistoryEntry[]): Promise<void> {
  if (!supabase) return;
  await ensureSession(sessionId);
  // Keep only last 50 history entries
  const recent = history.slice(0, 50);
  await supabase.from('history')
    .delete()
    .eq('session_id', sessionId);
  if (recent.length > 0) {
    await supabase.from('history').insert(
      recent.map(h => ({
        session_id: sessionId,
        action_type: h.type,
        description: h.desc,
        snapshot: h.undo,
      }))
    );
  }
}

export async function saveSnapshots(sessionId: string, snapshots: Snapshot[]): Promise<void> {
  if (!supabase) return;
  await ensureSession(sessionId);
  await supabase.from('snapshots').delete().eq('session_id', sessionId);
  if (snapshots.length > 0) {
    await supabase.from('snapshots').insert(
      snapshots.map(s => ({
        session_id: sessionId,
        name: s.name,
        data: s.data,
      }))
    );
  }
}

export async function loadSession(sessionId: string): Promise<{
  accounts: ConsolidatedAccount[] | null;
  snapshots: Snapshot[];
} | null> {
  if (!supabase) return null;
  const [acctRes, snapRes] = await Promise.all([
    supabase.from('accounts').select('data').eq('session_id', sessionId).single(),
    supabase.from('snapshots').select('name,data').eq('session_id', sessionId).order('created_at'),
  ]);
  if (!acctRes.data && !snapRes.data?.length) return null;
  return {
    accounts: acctRes.data?.data ?? null,
    snapshots: (snapRes.data || []).map(r => ({ name: r.name, data: r.data })),
  };
}
