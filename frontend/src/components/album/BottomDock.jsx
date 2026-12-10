import { LayoutGrid, ScanFace, Heart, Share2, Download } from 'lucide-react';

// Thumb-reach actions on phones. Hidden on desktop (the sticky bar has them).
export default function BottomDock({ onChapters, onFindMe, onFavorites, favCount, onShare, onDownload, favActive, visible = true }) {
  return (
    <nav
      aria-label="Album actions"
      className={`md:hidden fixed bottom-0 inset-x-0 z-50 pb-safe pt-2 px-3 bg-porcelain/90 backdrop-blur-xl border-t border-kumkum/10 transition-transform duration-300 ease-out ${visible ? 'translate-y-0' : 'translate-y-[130%]'}`}
    >
      <div className="relative flex items-end justify-between max-w-sm mx-auto">
        <DockItem icon={LayoutGrid} label="Chapters" onClick={onChapters} />
        <DockItem icon={Heart} label="Favourites" onClick={onFavorites} badge={favCount} active={favActive} />

        {/* Raised centre action */}
        <button
          onClick={onFindMe}
          className="album-focus -mt-7 flex flex-col items-center gap-1"
          aria-label="Find my photos with a selfie"
        >
          <span className="w-[3.75rem] h-[3.75rem] rounded-full bg-kumkum text-marigold flex items-center justify-center shadow-[0_10px_24px_-8px_rgba(30,24,19,0.7)] ring-4 ring-porcelain active:scale-95 transition-transform">
            <ScanFace className="w-7 h-7" />
          </span>
          <span className="text-[0.7rem] font-medium text-kumkum">Find me</span>
        </button>

        <DockItem icon={Download} label="Download" onClick={onDownload} />
        <DockItem icon={Share2} label="Share" onClick={onShare} />
      </div>
    </nav>
  );
}

function DockItem({ icon: Icon, label, onClick, badge, active }) {
  return (
    <button onClick={onClick} className="album-focus relative flex flex-col items-center gap-1 w-16 py-1 active:scale-95 transition-transform">
      <Icon className={`w-[22px] h-[22px] ${active ? 'text-kumkum fill-kumkum/15' : 'text-album/65'}`} />
      <span className={`text-[0.7rem] ${active ? 'text-kumkum font-medium' : 'text-album/60'}`}>{label}</span>
      {badge > 0 && (
        <span className="absolute top-0 right-3 min-w-[1.1rem] h-[1.1rem] px-1 rounded-full bg-marigold text-wine text-[0.65rem] font-semibold flex items-center justify-center">
          {badge}
        </span>
      )}
    </button>
  );
}
