import { useEffect, useState } from 'react';

/** Like ui/useMedia, but false where the environment has no matchMedia (unit tests). */
export function useMediaQuery(query: string) {
  const read = () => typeof matchMedia === 'function' && matchMedia(query).matches;
  const [match, setMatch] = useState(read);
  useEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const m = matchMedia(query);
    const on = () => setMatch(m.matches);
    on();
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, [query]);
  return match;
}
