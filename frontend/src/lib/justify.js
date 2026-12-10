// Justified rows: every photo keeps its full frame (no cropping). Photos are
// packed into rows that fill the width exactly, and each row's height is
// whatever makes that true - close to `target`, never far from it.
//
// aspects: width/height per photo, in order
// returns: [{ height, items: [{ index, width }] }]
export function justifyRows(aspects, containerWidth, target, gap) {
  const rows = [];
  if (!containerWidth || !aspects.length) return rows;

  let start = 0;
  let sum = 0; // sum of aspect ratios in the current row

  const heightFor = (s, n) => (containerWidth - gap * (n - 1)) / s;

  const close = (end, s) => {
    const n = end - start;
    const height = heightFor(s, n);
    rows.push(build(start, end, height));
    start = end;
    sum = 0;
  };

  const build = (from, to, height) => {
    const items = [];
    let used = 0;
    for (let i = from; i < to; i++) {
      // Last item absorbs rounding so the row edge is perfectly flush
      const width = i === to - 1
        ? Math.max(1, containerWidth - used - gap * (to - from - 1))
        : Math.round(aspects[i] * height);
      used += i === to - 1 ? 0 : width;
      items.push({ index: i, width });
    }
    return { height: Math.round(height), items };
  };

  for (let i = 0; i < aspects.length; i++) {
    const a = aspects[i];
    const withThis = sum + a;
    const n = i - start + 1;
    const h = heightFor(withThis, n);

    if (h <= target) {
      // Adding this photo pushed the row below target height. Keep it if
      // that lands closer to target than stopping before it would.
      const hWithout = n > 1 ? heightFor(sum, n - 1) : Infinity;
      if (n > 1 && Math.abs(hWithout - target) < Math.abs(h - target)) {
        close(i, sum);
        sum = a;
        if (i === aspects.length - 1) break;
        continue;
      }
      sum = withThis;
      close(i + 1, sum);
    } else {
      sum = withThis;
    }
  }

  // Leftovers: a short last row stays at target height, left-aligned,
  // instead of being blown up to fill the width.
  if (start < aspects.length) {
    const n = aspects.length - start;
    const fillH = heightFor(sum, n);
    const height = Math.min(fillH, target);
    const items = [];
    for (let i = start; i < aspects.length; i++) items.push({ index: i, width: Math.round(aspects[i] * height) });
    if (fillH <= target * 1.15) {
      rows.push(build(start, aspects.length, fillH));
    } else {
      rows.push({ height: Math.round(height), items, partial: true });
    }
  }
  return rows;
}

// Row height that suits the screen: two-ish photos per row on a phone,
// four-ish on a laptop.
export function targetRowHeight(width) {
  if (width < 480) return Math.round(width * 0.62);
  if (width < 768) return 260;
  if (width < 1280) return 300;
  return 340;
}
