import { createClient } from '@supabase/supabase-js';
import type { RecordSource } from './domain';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const client = url && key ? createClient(url, key) : null;

export async function readRecords(sources: string[], serial?: string, signal?: AbortSignal) {
  if (!client) return [];
  const records: RecordSource[] = [];
  for (let offset = 0; ; offset += 250) {
    let query = client.from('sp_leitura').select('source,id,data').in('source', sources)
      .order('source').order('id').range(offset, offset + 249);
    if (serial) query = query.eq('serial', serial);
    if (signal) query = query.abortSignal(signal);
    const {data, error} = await query;
    if (error) throw error;
    records.push(...(data as RecordSource[]));
    if (data.length < 250) return records;
  }
}
