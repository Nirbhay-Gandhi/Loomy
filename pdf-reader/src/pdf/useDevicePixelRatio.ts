import { useEffect, useState } from 'react';

function readDpr(): number {
  if (typeof window === 'undefined') return 1;
  const dpr = window.devicePixelRatio;
  return Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
}

/**
 * Tracks `window.devicePixelRatio`, including zoom/monitor changes that do not
 * fire a regular window resize in every browser (e.g. moving between monitors).
 */
export function useDevicePixelRatio(): number {
  const [dpr, setDpr] = useState<number>(readDpr);

  useEffect(() => {
    let mediaQuery: MediaQueryList | null = null;

    const update = () => setDpr(readDpr());
    const arm = () => {
      mediaQuery?.removeEventListener('change', onMqChange);
      mediaQuery = window.matchMedia(`(resolution: ${readDpr()}dppx)`);
      mediaQuery.addEventListener('change', onMqChange);
    };
    const onMqChange = () => {
      update();
      arm();
    };

    arm();
    window.addEventListener('resize', update);
    window.visualViewport?.addEventListener('resize', update);
    return () => {
      window.removeEventListener('resize', update);
      window.visualViewport?.removeEventListener('resize', update);
      mediaQuery?.removeEventListener('change', onMqChange);
    };
  }, []);

  return dpr;
}
