/* ============================================================
   Toasts.tsx — renders the bottom-right toast stack.
   Listens for 'loomy:toast' events fired by the toast() helper.
   ============================================================ */
import { useEffect, useState } from 'react';

interface ToastItem {
  id: number;
  msg: string;
  icon: string;
}

export function Toasts() {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    const onToast = (e: Event) => {
      const { msg, icon } = (e as CustomEvent<{ msg: string; icon: string }>).detail;
      const id = Date.now() + Math.random();
      setItems((prev) => [...prev, { id, msg, icon }]);
      // auto-dismiss after 2.4s, like the prototype
      setTimeout(() => setItems((prev) => prev.filter((t) => t.id !== id)), 2400);
    };
    window.addEventListener('loomy:toast', onToast);
    return () => window.removeEventListener('loomy:toast', onToast);
  }, []);

  return (
    <div className="toasts">
      {items.map((t) => (
        <div className="toast" key={t.id}>
          <span className="msr sm">{t.icon}</span>
          <span>{t.msg}</span>
        </div>
      ))}
    </div>
  );
}
