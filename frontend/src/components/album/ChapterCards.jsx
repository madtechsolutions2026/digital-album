import { useState } from 'react';
import { sized, sizedSet, fallbackTo } from '../../lib/media';
import { useReveal } from '../../lib/reveal';

// The studio's chosen chapter cover; otherwise the first portrait-ish
// frame, since cards are tall; otherwise the first photo.
function coverOf(chapter) {
  const flagged = chapter.photos.filter((p) => p.photo_metadata?.chapter_cover);
  const chosen = flagged.find((p) => p.photo_metadata?.category === chapter.name) || flagged[0];
  if (chosen) return chosen;
  const tall = chapter.photos.find((p) => {
    const s = p.photo_metadata?.stored_size;
    return s?.width && s?.height && s.height >= s.width;
  });
  return tall || chapter.photos[0];
}

// The album's table of contents: one cover card per chapter.
export default function ChapterCards({ chapters, onOpen, title = 'Chapters', sectionId = 'chapters', min = 2 }) {
  const heading = useReveal();
  if (chapters.length < min) return null;

  return (
    <section id={sectionId} className="mx-auto max-w-6xl px-4 md:px-6 pt-10 pb-4 scroll-mt-28">
      <div ref={heading} className="reveal flex items-baseline justify-between px-1">
        <h2 className="font-bodoni text-[1.9rem] md:text-[2.4rem] leading-none">{title}</h2>
        <p className="text-sm text-album/55">{chapters.length} chapters</p>
      </div>

      <div className="mt-5 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 md:gap-5">
        {chapters.map((ch, i) => (
          <ChapterCard key={ch.name} chapter={ch} n={i + 1} onOpen={onOpen} />
        ))}
      </div>
    </section>
  );
}

function ChapterCard({ chapter, n, onOpen }) {
  const [loaded, setLoaded] = useState(false);
  const ref = useReveal();
  const cover = coverOf(chapter);

  return (
    <button
      ref={ref}
      style={{ '--i': (n - 1) % 4 }}
      onClick={() => onOpen(chapter.name)}
      className="album-focus reveal chapter-card group relative aspect-[4/5.4] rounded-2xl overflow-hidden bg-blush text-left"
    >
      {cover && (
        <img
          src={sized(cover.file_path, 640)}
          onError={fallbackTo(cover.file_path)}
          alt=""
          loading="lazy"
          decoding="async"
          onLoad={() => setLoaded(true)}
          className={`absolute inset-0 w-full h-full object-cover object-[50%_30%] transition-[opacity,transform] duration-700 ease-out group-hover:scale-[1.04] ${loaded ? 'opacity-100' : 'opacity-0'}`}
        />
      )}
      <span aria-hidden className="absolute inset-x-0 bottom-0 h-[42%] bg-gradient-to-t from-black/55 to-transparent" />
      <span className="photo-caption absolute left-3 right-3 bottom-3 md:left-4 md:right-4 md:bottom-4 text-white">
        <span className="block font-bodoni text-[1.2rem] md:text-[1.5rem] leading-[1.1] line-clamp-2">
          <span className="text-marigold mr-1.5">{String(n).padStart(2, '0')}</span>
          {chapter.label || chapter.name}
        </span>
        <span className="block text-[0.75rem] text-white/85 mt-1">{chapter.photos.length} photos</span>
      </span>
    </button>
  );
}
