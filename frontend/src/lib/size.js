/** 1.2 GB, 850 MB, 1 TB. Under 10 GB keeps one decimal. */
export function sizeText(bytes) {
  const units = [[1024 ** 4, 'TB'], [1024 ** 3, 'GB']];
  for (const [size, unit] of units) {
    if (bytes >= size) return `${(bytes / size).toFixed(bytes / size < 10 ? 1 : 0).replace(/\.0$/, '')} ${unit}`;
  }
  return bytes > 0 ? `${Math.max(1, Math.round(bytes / 1024 ** 2))} MB` : '0 MB';
}
