import { useRef, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { Copy, Check, ExternalLink, Download, MessageCircle } from 'lucide-react';
import { STUDIO } from '../../config/studio';

export function shareUrl(event) {
  return `${window.location.origin}/${STUDIO.slug}/${event.share_slug}`;
}

export default function ShareCard({ event, compact = false }) {
  const [copied, setCopied] = useState(false);
  const qrRef = useRef(null);
  const url = shareUrl(event);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* clipboard blocked */ }
  };

  const whatsappText = encodeURIComponent(
    `Your photos from ${event.name} are ready.\n\nOpen your album: ${url}\n\nTap "Find my photos" and take a selfie to see every photo you're in.\n\n- ${STUDIO.name}`
  );

  const downloadQr = () => {
    const canvas = qrRef.current?.querySelector('canvas');
    if (!canvas) return;
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `${event.name.replace(/[^a-z0-9]+/gi, '-')}-album-qr.png`;
    a.click();
  };

  return (
    <section className="rounded-3xl bg-ink text-white p-5 md:p-6">
      <div className={`flex ${compact ? 'flex-col' : 'flex-col sm:flex-row'} gap-5`}>
        <div className="flex-1 min-w-0">
          <h3 className="display-font text-[1.5rem] leading-tight">Client link</h3>
          <p className="text-sm text-white/65 mt-1">
            Anyone with this link can view and download every photo in this event.
          </p>

          <button
            onClick={copy}
            className="album-focus mt-4 w-full flex items-center gap-3 rounded-2xl bg-white/10 hover:bg-white/15 px-4 h-12 text-left transition-colors"
          >
            <span className="flex-1 truncate text-sm">{url}</span>
            {copied ? <Check className="w-4 h-4 text-[#d9d0c8] shrink-0" /> : <Copy className="w-4 h-4 shrink-0 text-white/70" />}
          </button>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <a
              href={`https://wa.me/?text=${whatsappText}`}
              target="_blank"
              rel="noreferrer"
              className="album-focus h-11 rounded-full bg-[#d9d0c8] text-ink font-medium text-sm inline-flex items-center justify-center gap-2"
            >
              <MessageCircle className="w-4 h-4" /> WhatsApp
            </a>
            <a
              href={url}
              target="_blank"
              rel="noreferrer"
              className="album-focus h-11 rounded-full border border-white/30 text-sm inline-flex items-center justify-center gap-2 hover:bg-white/10"
            >
              <ExternalLink className="w-4 h-4" /> Preview album
            </a>
          </div>

          <p className="mt-4 text-xs text-white/50">
            Event code {event.access_code} also works at /gallery with the password you saved.
          </p>
        </div>

        <div className="flex sm:flex-col items-center gap-3 shrink-0">
          <div ref={qrRef} className="bg-white p-2.5 rounded-2xl">
            <QRCodeCanvas value={url} size={compact ? 120 : 132} fgColor="#2A0A12" level="M" />
          </div>
          <button onClick={downloadQr} className="album-focus text-xs text-white/75 inline-flex items-center gap-1.5 hover:text-white">
            <Download className="w-3.5 h-3.5" /> QR for print
          </button>
        </div>
      </div>
    </section>
  );
}
