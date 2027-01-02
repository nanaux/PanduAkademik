import { useEffect, useRef, useState } from 'react';

/* Tarik ke bawah dari paling atas untuk memuat ulang (HP/tablet layar sentuh).
   Mengembalikan jarak tarikan (px) untuk menggambar penanda. */
export default function usePullToRefresh(onRefresh, { threshold = 64, max = 96 } = {}) {
  const [pull, setPull] = useState(0);
  const cb = useRef(onRefresh);
  cb.current = onRefresh;
  useEffect(() => {
    const scroller = document.querySelector('.main-scrollable-area') || document.scrollingElement;
    if (!scroller || !('ontouchstart' in window)) return undefined;
    let y0 = null; let dist = 0;
    const top = () => (scroller === document.scrollingElement ? window.scrollY : scroller.scrollTop) <= 0;
    const start = (e) => { y0 = top() && e.touches.length === 1 ? e.touches[0].clientY : null; dist = 0; };
    const move = (e) => {
      if (y0 === null) return;
      const d = e.touches[0].clientY - y0;
      if (d <= 0) { y0 = null; setPull(0); return; }
      dist = Math.min(d * 0.5, max);
      setPull(dist);
    };
    const end = () => {
      if (y0 !== null && dist >= threshold) cb.current();
      y0 = null; dist = 0; setPull(0);
    };
    scroller.addEventListener('touchstart', start, { passive: true });
    scroller.addEventListener('touchmove', move, { passive: true });
    scroller.addEventListener('touchend', end);
    scroller.addEventListener('touchcancel', end);
    return () => {
      scroller.removeEventListener('touchstart', start);
      scroller.removeEventListener('touchmove', move);
      scroller.removeEventListener('touchend', end);
      scroller.removeEventListener('touchcancel', end);
    };
  }, [threshold, max]);
  return { pull, ready: pull >= threshold };
}
