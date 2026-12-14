import {useEffect, useRef, useState} from 'react';
import {Download} from 'lucide-react';
import type {SupabaseClient} from '@supabase/supabase-js';
import {exportFile, shareCancelled} from './nativeFiles';

export function ClubMemberExport({client, clubId}: {client: SupabaseClient; clubId: string}) {
  const request = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => () => request.current?.abort(), []);

  async function download() {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError('');

    try {
      const {data, error} = await client.rpc('export_club_members', {target_club: clubId})
        .abortSignal(controller.signal);
      if (controller.signal.aborted) return;
      if (error?.code === '42501') {
        setError('Export je dostupný jen trenérovi nebo správci tohoto klubu.');
        return;
      }
      if (error || !data) throw new Error('Export unavailable');

      const day = new Date(data.exportedAt).toISOString().slice(0, 10);
      const file = new File([JSON.stringify(data, null, 2) + '\n'],
        `trenomi-clenove-${clubId}-${day}.json`, {type: 'application/json'});
      await exportFile(file);
    } catch (error) {
      if (!controller.signal.aborted && !shareCancelled(error)) {
        setError('Export členů se nepodařilo uložit. Zkuste to znovu.');
      }
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return <>
    <button className="text-button" type="button" disabled={busy} onClick={() => void download()}>
      <Download size={16} aria-hidden="true"/> {busy ? 'Připravuji export…' : 'Exportovat členy do JSON'}
    </button>
    {error && <p className="auth-error" role="alert">{error}</p>}
  </>;
}
