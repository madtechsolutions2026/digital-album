// Photos live on another origin (R2), where <a download> is ignored and the
// browser just navigates to the image. Fetch it as a blob first so it saves
// as a file; fall back to opening it if the bucket blocks CORS.
export async function downloadPhoto(url, filename = 'photo.webp') {
  try {
    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) throw new Error(String(res.status));
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 4000);
  } catch {
    window.open(url, '_blank', 'noopener');
  }
}

export function photoFilename(photo, eventName = 'album') {
  const base = (eventName || 'album').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '');
  const ext = (photo.file_path.split('?')[0].split('.').pop() || 'webp').slice(0, 5);
  return `${base}-${photo.photo_id}.${ext}`;
}
