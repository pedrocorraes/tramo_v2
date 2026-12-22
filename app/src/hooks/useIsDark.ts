import { useEffect, useState } from 'react';

// Item 280 — A-6 (20/10/2026): "o escuro está ligado?" para quem desenha com cores fixas em código (ex.: a faixa de hoje
// do Gantt, que é uma prop e não CSS). Lê o atributo data-theme do <html> (utils/appearance.ts) e acompanha a troca.
export const useIsDark = (): boolean => {
  const read = () => typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'dark';
  const [isDark, setIsDark] = useState<boolean>(read);
  useEffect(() => {
    if (typeof MutationObserver === 'undefined') return;
    const obs = new MutationObserver(() => setIsDark(read()));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => obs.disconnect();
  }, []);
  return isDark;
};
