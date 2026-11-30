'use client';

import { useEffect, useState } from 'react';

/**
 * Reads `#token=...` from the URL. Email links carry one-time tokens in the fragment so they never reach server logs
 * or Referer headers; the fragment is removed from the address bar after reading.
 * Returns undefined while loading, null when absent.
 */
export function useFragmentToken() {
  const [token, setToken] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    const value = new URLSearchParams(window.location.hash.slice(1)).get('token');
    setToken(value);
    if (value) window.history.replaceState(null, '', window.location.pathname);
  }, []);
  return token;
}
