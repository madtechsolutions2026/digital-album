import { useEffect, useRef } from 'react';

// Scroll-in reveal. One shared IntersectionObserver marks elements with
// data-in the first time they enter the screen; CSS does the animation
// (see .reveal / .reveal-row in index.css). A data attribute is used rather
// than a class so React re-renders never strip it.
let observer;
function getObserver() {
  if (!observer) {
    observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.dataset.in = '1';
            observer.unobserve(e.target);
          }
        }
      },
      { rootMargin: '0px 0px -6% 0px', threshold: 0.06 }
    );
  }
  return observer;
}

const reduced = () =>
  typeof window === 'undefined' ||
  !('IntersectionObserver' in window) ||
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function useReveal() {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduced()) {
      el.dataset.in = '1';
      return;
    }
    const io = getObserver();
    io.observe(el);
    return () => io.unobserve(el);
  }, []);
  return ref;
}
