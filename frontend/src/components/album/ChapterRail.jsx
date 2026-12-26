import { sized, fallbackTo } from '../../lib/media';
// Chapters as a row of arch windows - swipe on mobile, wraps on desktop.
export default function ChapterRail({ chapters, onOpen }) {
  if (chapters.length < 2) return null;

  return (
    <section id="chapters" className="pt-12 pb-4 scroll-mt-28">
      <div className="mx-auto max-w-6xl px-5 flex items-baseline justify-between">
        <h2 className="font-bodoni text-[1.9rem] leading-none">Chapters</h2>
        <p className="text-sm text-album/55">{chapters.length} parts of the day</p>
      </div>

      <div className="mt-6 flex gap-4 overflow-x-auto no-scrollbar snap-x snap-mandatory px-5 pb-2 md:mx-auto md:max-w-6xl md:grid md:grid-cols-4 lg:grid-cols-6 md:overflow-visible">
        {chapters.map((ch) => {
          const cover = ch.photos[Math.min(1, ch.photos.length - 1)] || ch.photos[0];
          return (
            <button
              key={ch.name}
              onClick={() => onOpen(ch.name)}
              className="album-focus group snap-start shrink-0 w-[42vw] max-w-[11rem] md:w-auto md:max-w-none text-left"
            >
              <div className="arch aspect-[3/4.3] bg-blush ring-1 ring-kumkum/10">
                {cover && (
                  <img
                    src={sized(cover.file_path, 640)}
                    onError={fallbackTo(cover.file_path)}
                    alt=""
                    loading="lazy"
                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                  />
                )}
              </div>
              <p className="mt-3 font-bodoni text-[1.15rem] leading-tight">{ch.name}</p>
              <p className="text-[0.8rem] text-album/50 mt-0.5">{ch.photos.length} photos</p>
            </button>
          );
        })}
      </div>
    </section>
  );
}
