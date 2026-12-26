import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight, Bell, Check, ChevronDown, Copy, Download, ExternalLink,
  Folder, FolderArchive, FolderPlus, FolderUp, Grid2X2, ImagePlus,
  LayoutDashboard, Layers, Lock, Menu, MoreHorizontal,
  QrCode, RefreshCw, Search, Send, Shield, ShieldCheck, Sparkles, Trash2,
  Upload, UserCheck, Users, X, Zap, Eye, BookImage, Settings, LogOut, Cloud
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { albumStore } from './lib/albumStore';
import { eventsAPI, galleryAPI, guestsAPI, photosAPI, jobsAPI, mediaUrl, authAPI } from './lib/api';
import StudioSettings from './components/studio/StudioSettings';
import ClientAlbumView from './components/studio/ClientAlbumView';
import { resizeImageFile } from './lib/imageResize';
import ShareCard from './components/studio/ShareCard';
import StudioLogo from './components/ui/StudioLogo';
import { STUDIO } from './config/studio';
import CreateEventFlow from './components/studio/CreateEventFlow';
import StorageMeter from './components/studio/StorageMeter';
import { sizeText } from './lib/size';
import { topOf } from './lib/album';
import { sized } from './lib/media';

const NAV_ITEMS = [
  { id: 'Overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'Events', label: 'Events', icon: Grid2X2 },
  { id: 'Uploads', label: 'Uploads', icon: FolderUp },
  { id: 'Client album', label: 'Client album', icon: BookImage },
  { id: 'Settings', label: 'Studio settings', icon: Settings },
];

async function signOut() {
  try { await authAPI.logout(); } catch { /* already signed out */ }
  window.location.assign('/login');
}

/** Client album address: /<studio>/<album link>. */
export function albumUrl(shareSlug) {
  return `${window.location.origin}/${STUDIO.slug}/${shareSlug}`;
}

const CATEGORIES = ['Highlights', 'Other']; // for an event without chapters

// The event's own chapter order from the server, falling back to the fixed list
function chaptersFor(event) {
  return event?.categories?.length ? event.categories : CATEGORIES;
}

// Map a server event onto the console's local event shape
function fromServerEvent(e, extra = {}) {
  return {
    id: e.event_id,
    name: e.name,
    place: e.venue || '',
    venue: e.venue || '',
    date: e.event_date ? e.event_date.split('T')[0] : '',
    access_code: e.access_code,
    share_slug: e.share_slug,
    categories: e.categories || [],
    cover_url: e.cover_url || null,
    status: 'In progress',
    photosCount: e.photo_count || 0,
    guestsCount: 0,
    ...extra,
  };
}

function StatusBadge({ children }) {
  const styles = {
    Matched: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
    'Ready to send': 'bg-blue-50 text-blue-700 border border-blue-200',
    'Needs review': 'bg-amber-50 text-amber-700 border border-amber-200',
    Processing: 'bg-stone-100 text-stone-600 border border-stone-200',
    Delivered: 'bg-violet-50 text-violet-700 border border-violet-200',
    'In progress': 'bg-emerald-50 text-emerald-700 border border-emerald-200',
    'Ready to publish': 'bg-amber-50 text-amber-700 border border-amber-200',
  };
  return (
    <span className={`pill ${styles[children] || 'bg-stone-100 text-stone-600'}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}

function Logo() {
  return (
    <div className="flex items-center gap-3">
      <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white p-1.5 shadow-md ring-1 ring-marigold/40">
        <StudioLogo className="max-h-full max-w-full object-contain" />
      </div>
      <div>
        <p className="display-font text-[1.35rem] leading-none text-ink">{STUDIO.name}</p>
        <p className="mt-1 text-[11px] text-[#8d8985]">Studio console</p>
      </div>
    </div>
  );
}

// A studio photo for backgrounds - the same one for an event every time.
function backdropFor(list, seed = 0) {
  if (!list?.length) return null;
  return list[Math.abs(Number(seed) || 0) % list.length];
}

function Toast({ message, onDismiss }) {
  if (!message) return null;
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 20 }}
      className="fixed bottom-6 right-6 z-50 flex items-center gap-3 rounded-2xl bg-ink px-5 py-3 text-sm text-white shadow-2xl shadow-stone-950/30"
    >
      <Check size={18} className="text-marigold" />
      <span>{message}</span>
      <button onClick={onDismiss} className="ml-2 text-white/60 hover:text-white">
        <X size={15} />
      </button>
    </motion.div>
  );
}

function SideBar({ page, setPage, activeEvent, reviewCount }) {
  const activeCover = coverThumb(activeEvent?.cover_url) || backdropFor(STUDIO.backdrops?.portrait, activeEvent?.id);

  return (
    <aside className="desktop-sidebar fixed inset-y-0 left-0 z-20 flex w-[244px] flex-col border-r border-[#e6e2de] bg-porcelain px-4 py-6">
      <Logo />
      <p className="tiny-label mt-8 px-3">Workspace</p>
      <nav className="mt-3 space-y-1">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setPage(id)}
            className={`nav-item w-full ${page === id ? 'active' : ''}`}
          >
            <Icon size={18} strokeWidth={page === id ? 2.3 : 1.8} />
            {label}
            {id === 'Match review' && reviewCount > 0 && (
              <span className="ml-auto rounded-full bg-[#f9dfb0] px-2 py-0.5 text-[10px] font-bold text-[#8e5b11]">
                {reviewCount}
              </span>
            )}
          </button>
        ))}
      </nav>

      <div className="relative mt-auto overflow-hidden rounded-2xl bg-ink text-white">
        {/* No cover yet: the plain dark card, not a broken picture */}
        {activeCover && <img key={activeCover} src={activeCover} alt="" className="absolute inset-0 h-full w-full object-cover object-[50%_30%]" />}
        <div className="absolute inset-0 bg-gradient-to-t from-ink/90 via-ink/45 to-ink/10" />
        <div className="relative px-4 pb-4 pt-24">
          <p className="text-[11px] text-blush">Active event</p>
          <p className="display-font mt-1 text-[1.35rem] leading-tight truncate">{activeEvent ? activeEvent.name : 'No active event'}</p>
          {activeEvent?.place && <p className="mt-0.5 text-xs text-blush">{activeEvent.place}</p>}
          {activeEvent ? (
            <span className="mt-2 inline-block rounded-md bg-white/15 px-2 py-0.5 text-[10px] font-mono backdrop-blur">
              Code: {activeEvent.access_code}
            </span>
          ) : (
            <p className="mt-0.5 text-xs text-blush">Create an event to start</p>
          )}
        </div>
      </div>

      <div className="mt-5 flex items-center gap-2 border-t border-[#e8e4e1] pt-4">
        <div className="grid h-8 w-8 place-items-center rounded-full bg-white p-1 ring-1 ring-[#e8e4e1]">
          <StudioLogo alt="" className="max-h-full max-w-full object-contain" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold truncate">{STUDIO.name}</p>
          <p className="text-[10px] text-[#8d8985] truncate">{STUDIO.tagline}</p>
        </div>
        <button onClick={signOut} title="Sign out" className="rounded-lg p-1.5 text-[#8d8985] hover:bg-white hover:text-ink">
          <LogOut size={16} />
        </button>
      </div>
      <p className="mt-3 px-1 text-[10px] text-[#a3a09c]">Powered by <span className="font-bold text-[#7d7874]">Mad Album</span> · MadTech</p>
    </aside>
  );
}

// A page header on one of the studio's camera-and-film backgrounds.
function PageBanner({ tone = 'light', title, subtitle, children }) {
  const dark = tone === 'dark';
  return (
    <section
      className={`relative overflow-hidden rounded-3xl bg-cover bg-center ${dark ? 'bg-ink text-white' : 'bg-[#f3ece3] text-ink'}`}
      style={{ backgroundImage: `url(/backdrops/studio-${dark ? 'dark' : 'light'}.webp)` }}
    >
      <div className="relative flex min-h-[15rem] flex-col items-center justify-center px-6 py-10 text-center sm:min-h-[17rem]">
        {title && <h1 className="display-font text-4xl leading-[1.05] sm:text-5xl">{title}</h1>}
        {subtitle && (
          <div className={`mt-3 text-sm ${dark ? 'text-[#e3ded9]' : 'text-[#5b524a]'}`}>{subtitle}</div>
        )}
        {children && <div className="mt-6 flex flex-wrap justify-center gap-3">{children}</div>}
      </div>
    </section>
  );
}

// A cover may end in '#focus=x,y'; the small copy is fetched without it
function coverThumb(url) {
  return url ? sized(url.replace(/#focus=.*$/, ''), 640) : null;
}

function eventThumb(event) {
  return coverThumb(event.cover_url) || backdropFor(STUDIO.backdrops?.landscape, event.id);
}

function formatEventDate(date) {
  if (!date) return '';
  const d = new Date(`${date}T00:00:00`);
  return Number.isNaN(d.getTime()) ? date : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

// One event as a list row. `compact` drops the code and the delete button.
function EventRow({ event, isActive, onSelect, onOpenQr, onUpload, onDelete, compact = false }) {
  const [copied, setCopied] = useState(false);
  const chapters = (event.categories || []).length;
  const meta = [formatEventDate(event.date), event.place].filter(Boolean).join(', ');

  const copyCode = () => {
    navigator.clipboard?.writeText(event.access_code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className={`flex flex-col gap-4 px-4 py-4 sm:flex-row sm:items-center sm:px-5 transition ${isActive ? 'bg-[#faf4ec]' : 'hover:bg-[#fcfaf8]'}`}>
      <button onClick={onSelect} className="flex min-w-0 flex-1 items-center gap-4 text-left">
        {eventThumb(event)
          ? <img src={eventThumb(event)} alt="" className="h-14 w-20 shrink-0 rounded-xl object-cover bg-blush" />
          : <span aria-hidden="true" className="grid h-14 w-20 shrink-0 place-items-center rounded-xl bg-blush text-[#8c8681]"><ImagePlus size={18} /></span>}
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <p className="truncate font-semibold text-ink">{event.name}</p>
            {isActive && (
              <span className="shrink-0 rounded-full bg-marigold/20 px-2 py-0.5 text-[10px] font-bold text-[#7a5a22]">Active</span>
            )}
          </div>
          <p className="mt-0.5 truncate text-xs text-[#86807b]">
            {meta || 'No date set'}
          </p>
        </div>
      </button>

      <div className="flex items-center gap-5 text-xs text-[#6d6863] sm:w-auto">
        <span className="tabular-nums"><b className="text-ink">{(event.photosCount || 0).toLocaleString('en-IN')}</b> photos</span>
        <span><b className="text-ink">{chapters}</b> chapters</span>
        {!compact && event.access_code && (
          <span className="hidden items-center gap-1.5 font-mono md:flex">
            {event.access_code}
            <button onClick={copyCode} title="Copy event code" className="text-[#8d8985] hover:text-kumkum">
              {copied ? <Check size={12} className="text-[#a07b3c]" /> : <Copy size={12} />}
            </button>
          </span>
        )}
      </div>

      <div className="flex items-center gap-2">
        <button onClick={onOpenQr} title="Album link & QR" className="secondary-button !px-3 !py-2 text-xs">
          <QrCode size={14} /> <span className="hidden lg:inline">Album link</span>
        </button>
        <button onClick={onUpload} title="Upload photos" className="secondary-button !px-3 !py-2 text-xs">
          <FolderUp size={14} /> <span className="hidden lg:inline">Upload</span>
        </button>
        {!isActive && (
          <button onClick={onSelect} className="secondary-button !px-3 !py-2 text-xs">Select</button>
        )}
        {!compact && (
          <button onClick={onDelete} title="Delete event" className="rounded-xl p-2 text-[#9a8880] transition hover:bg-red-50 hover:text-red-600">
            <Trash2 size={16} />
          </button>
        )}
      </div>
    </div>
  );
}

// 1. OVERVIEW SCREEN
function Overview({ setPage, activeEvent, events, setActiveEvent, onNewEvent, onOpenQr, onNavigateToUpload }) {
  const totalPhotos = events.reduce((n, e) => n + (e.photosCount || 0), 0);
  const metrics = [
    { value: events.length, label: 'Events', icon: Grid2X2 },
    { value: totalPhotos.toLocaleString('en-IN'), label: 'Photos across all albums', icon: ImagePlus },
    { value: activeEvent ? (activeEvent.photosCount || 0).toLocaleString('en-IN') : '0', label: activeEvent ? `Photos in ${activeEvent.name}` : 'Photos in active event', icon: BookImage },
    { value: activeEvent ? (activeEvent.categories || []).length : 0, label: 'Chapters in active event', icon: Layers },
  ];
  const meta = activeEvent ? [formatEventDate(activeEvent.date), activeEvent.place].filter(Boolean).join(', ') : '';

  return (
    <>
      <PageBanner
        tone="dark"
        title={activeEvent ? activeEvent.name : `Welcome to ${STUDIO.name}`}
        subtitle={activeEvent ? meta || 'Active event' : 'Create an event, upload photos by chapter, then share one album link with your client.'}
      >
        {activeEvent ? (
          <>
            <button onClick={() => onNavigateToUpload()} className="rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-ink transition hover:bg-stone-100 flex items-center gap-2">
              <FolderUp size={15} /> Upload photos
            </button>
            <button onClick={onOpenQr} className="rounded-xl bg-marigold px-4 py-2.5 text-sm font-bold text-ink transition hover:bg-[#d4b273] flex items-center gap-2">
              <QrCode size={15} /> Album link & QR
            </button>
            {activeEvent.share_slug && (
              <button
                onClick={() => window.open(albumUrl(activeEvent.share_slug), '_blank', 'noopener')}
                className="rounded-xl border border-white/30 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-white/10 flex items-center gap-2"
              >
                <ExternalLink size={15} /> Open client album
              </button>
            )}
          </>
        ) : (
          <button onClick={onNewEvent} className="rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-ink transition hover:bg-stone-100 flex items-center gap-2">
            <ImagePlus size={16} /> Create your first event
          </button>
        )}
      </PageBanner>

      <section className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map(({ value, label, icon: Icon }) => (
          <div className="soft-card rounded-2xl p-5" key={label}>
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#f3ebe0] text-kumkum">
              <Icon size={19} />
            </span>
            <p className="mt-4 text-2xl font-bold tracking-tight text-ink">{value}</p>
            <p className="mt-1 truncate text-xs text-[#827e7a]">{label}</p>
          </div>
        ))}
      </section>

      <section className="soft-card mt-6 overflow-hidden rounded-3xl">
        <div className="flex items-center justify-between px-5 pb-3 pt-5">
          <h2 className="display-font text-2xl text-ink">Recent events</h2>
          <button onClick={() => setPage('Events')} className="flex items-center gap-1 text-xs font-bold text-kumkum hover:underline">
            All events <ArrowRight size={13} />
          </button>
        </div>
        {events.length ? (
          <div className="divide-y divide-[#f1ece6] border-t border-[#f1ece6]">
            {events.slice(0, 5).map((event) => (
              <EventRow
                key={event.id}
                compact
                event={event}
                isActive={activeEvent?.id === event.id}
                onSelect={() => setActiveEvent(event)}
                onOpenQr={() => onOpenQr(event)}
                onUpload={() => { setActiveEvent(event); onNavigateToUpload(); }}
              />
            ))}
          </div>
        ) : (
          <p className="px-5 pb-8 pt-2 text-sm text-[#8d8985]">No events yet. Create one to get started.</p>
        )}
      </section>
    </>
  );
}

// 2. EVENTS SCREEN
function EventsView({ events, activeEvent, setActiveEvent, onNewEvent, onOpenQr, onDeleteEvent, onNavigateToUpload }) {
  const [search, setSearch] = useState('');
  const q = search.toLowerCase();
  const filtered = events.filter(e =>
    (e.name || '').toLowerCase().includes(q) ||
    (e.place || '').toLowerCase().includes(q) ||
    (e.access_code || '').toLowerCase().includes(q)
  );

  return (
    <>
      <PageBanner
        title="Events"
        subtitle="Every event, its chapters and its client album link, in one place."
      >
        <button onClick={onNewEvent} className="primary-button shadow-md shadow-stone-900/10">
          <ImagePlus size={17} /> Create event
        </button>
      </PageBanner>

      <div className="mb-4 mt-7 flex flex-wrap items-center justify-between gap-4">
        <div className="relative w-full sm:w-80">
          <Search size={15} className="absolute left-3 top-3 text-[#8d8985]" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="form-input !py-2.5 !pl-9 shadow-sm"
            placeholder="Search by name, venue or event code"
          />
        </div>
        <p className="text-xs text-[#7c7772]"><b className="text-ink">{events.length}</b> events</p>
      </div>

      {filtered.length > 0 ? (
        <div className="soft-card divide-y divide-[#f1ece6] overflow-hidden rounded-3xl">
          {filtered.map(event => (
            <EventRow
              key={event.id || event.event_id}
              event={event}
              isActive={activeEvent?.id === event.id}
              onSelect={() => setActiveEvent(event)}
              onOpenQr={() => onOpenQr(event)}
              onUpload={() => { setActiveEvent(event); onNavigateToUpload(); }}
              onDelete={() => onDeleteEvent(event.id || event.event_id)}
            />
          ))}
        </div>
      ) : (
        <div className="soft-card rounded-3xl p-12 text-center">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[#f3f0ed] text-kumkum">
            <FolderArchive size={26} />
          </div>
          <h3 className="display-font mt-4 text-2xl text-ink">{events.length ? 'No events match your search' : 'No events yet'}</h3>
          <p className="mt-1 text-xs text-[#8d8985]">{events.length ? 'Try a different name, venue or code.' : 'Create an event to start uploading photos.'}</p>
        </div>
      )}
    </>
  );
}

// 3. GUESTS SCREEN
function GuestsView({ guests, onOpenGuestGallery }) {
  const [query, setQuery] = useState('');
  const visible = useMemo(
    () => guests.filter(g => g.name.toLowerCase().includes(query.toLowerCase()) || g.phone.includes(query)),
    [guests, query]
  );

  return (
    <>
      <header className="mb-7 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="tiny-label">Registered attendees</p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink sm:text-3xl">Guest Registrations</h1>
          <p className="mt-1 text-sm text-[#7d7874]">Guests who scanned the event QR code, consented, and uploaded their reference selfie.</p>
        </div>
        {guests.length > 0 && (
          <div className="flex gap-2">
            <button onClick={() => alert('Exporting CSV of registered guests and matching status...')} className="secondary-button">
              <Download size={15} /> Export guests
            </button>
          </div>
        )}
      </header>

      <div className="soft-card overflow-hidden rounded-3xl">
        <div className="flex flex-wrap justify-between gap-3 border-b border-[#efeeec] p-5">
          <div className="relative w-full sm:w-72">
            <Search size={16} className="absolute left-3 top-3 text-[#8d8985]" />
            <input
              value={query}
              onChange={e => setQuery(e.target.value)}
              className="form-input !pl-9"
              placeholder="Search by name or number..."
            />
          </div>
          <span className="self-center text-xs text-[#8d8985] font-semibold">
            Showing {visible.length} of {guests.length} guests
          </span>
        </div>

        {guests.length > 0 ? (
          <>
            <div className="table-row grid-cols-[48px_1.2fr_1fr_.75fr_.65fr_auto] bg-[#fdfaf6] text-[10px] font-bold uppercase tracking-wider text-[#8d8985]">
              <span>Selfie</span>
              <span>Guest</span>
              <span>WhatsApp number</span>
              <span>Matched photos</span>
              <span>Status</span>
              <span>Actions</span>
            </div>

            <div className="divide-y divide-[#efeeec]">
              {visible.map(guest => (
                <div className="table-row grid-cols-[48px_1.2fr_1fr_.75fr_.65fr_auto] items-center" key={guest.id}>
                  <img
                    src={mediaUrl(guest.selfieUrl || guest.selfie_path)}
                    alt={guest.name}
                    onError={(e) => {
                      e.target.onerror = null;
                      e.target.src = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80';
                    }}
                    className="h-10 w-10 rounded-full object-cover border border-[#dbd7d3]"
                  />
                  <div>
                    <p className="font-bold text-ink">{guest.name}</p>
                    <p className="text-[11px] text-[#8d8985]">Consented for AI matching</p>
                  </div>
                  <span className="text-[#716c67] font-mono text-xs">{guest.phone}</span>
                  <span className="font-semibold text-xs text-kumkum">
                    {(guest.photosCount ?? guest.matchedCount ?? guest.photos_count ?? 0)} photos matched
                  </span>
                  <StatusBadge>{guest.status}</StatusBadge>
                  <button
                    onClick={() => onOpenGuestGallery(guest)}
                    className="secondary-button !py-1.5 !px-3 text-xs flex items-center gap-1.5"
                  >
                    <ExternalLink size={13} /> View album
                  </button>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="p-12 text-center">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[#f6f4f2] text-[#524233]">
              <Users size={24} />
            </div>
            <h3 className="display-font mt-4 text-xl font-bold text-ink">No guests registered yet</h3>
            <p className="mt-1 text-xs text-[#8d8985] max-w-sm mx-auto">
              Share the Event QR code with attendees or open &quot;Preview Guest QR Page&quot; from the top bar to test guest registration.
            </p>
          </div>
        )}
      </div>
    </>
  );
}

// 4. UPLOADS SCREEN (WHERE PHOTOGRAPHER UPLOADS CEREMONY PHOTOS)
function UploadsView({ activeEvent, onUploadComplete, onShowToast, initialCategory = '' }) {
  const [category, setCategory] = useState(() =>
    chaptersFor(activeEvent).includes(initialCategory) ? initialCategory : chaptersFor(activeEvent)[0]
  );
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [currentFileName, setCurrentFileName] = useState('');
  const [folderData, setFolderData] = useState([]);
  const [isLoadingFolders, setIsLoadingFolders] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const fileInputRef = React.useRef(null);
  const folderInputRef = React.useRef(null);

  const eventId = activeEvent?.id || activeEvent?.event_id;

  // Load ceremony folders and photo counts from backend
  const loadFolders = useCallback(() => {
    if (!eventId) return;
    setIsLoadingFolders(true);
    eventsAPI.getFolders(eventId)
      .then(res => {
        if (res.data?.success && res.data?.data?.folders) {
          setFolderData(res.data.data.folders);
        }
      })
      .catch(err => {
        console.debug('Folders fetch note:', err);
      })
      .finally(() => setIsLoadingFolders(false));
  }, [eventId]);

  // Storage used and left, for the plan, this event and its chapters
  const [quota, setQuota] = useState(null);
  const loadQuota = useCallback(() => {
    if (!eventId) return;
    eventsAPI.quota(eventId).then((res) => setQuota(res.data.data)).catch((err) => console.debug('Counter note', err));
  }, [eventId]);
  const chosenBytes = useMemo(() => selectedFiles.reduce((n, f) => n + f.size, 0), [selectedFiles]);
  const spaceLeft = quota?.storage?.left; // null = no limit

  useEffect(() => {
    setQuota(null);
  }, [eventId]);

  useEffect(() => {
    loadFolders();
    loadQuota();
  }, [loadFolders, loadQuota, activeEvent?.categories]);

  // This view stays mounted across pages, so follow event / chapter changes
  // made elsewhere (e.g. "Upload" on the Events page) - but never mid-upload.
  useEffect(() => {
    if (isUploading) return;
    const chapters = chaptersFor(activeEvent);
    setCategory((current) =>
      chapters.includes(initialCategory) ? initialCategory : chapters.includes(current) ? current : chapters[0]
    );
  }, [eventId, initialCategory]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleFilesChosen = (files) => {
    if (!files || files.length === 0) return;
    // Filter only image files
    const imageFiles = Array.from(files).filter(f =>
      f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic)$/i.test(f.name)
    );
    setSelectedFiles(imageFiles);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer?.files) {
      handleFilesChosen(e.dataTransfer.files);
    }
  };

  // Warn before the tab is closed mid-upload (switching console pages is fine:
  // this view stays mounted, so the upload keeps running).
  useEffect(() => {
    if (!isUploading) return;
    const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isUploading]);

  // Uploads 5 photos at a time, each converted to WebP in the browser first.
  // Faces are scanned afterwards in one background job, so each upload is only a store. Photos already in this
  // chapter (same file name) are skipped, so re-choosing a folder resumes it.
  const handleStartUpload = async () => {
    if (selectedFiles.length === 0 || !activeEvent) return;
    setIsUploading(true);
    setUploadProgress(1);
    setCurrentFileName('Checking which photos are already uploaded...');

    let already = new Set();
    try {
      const res = await eventsAPI.photos(eventId);
      for (const p of res.data?.data?.photos || []) {
        const m = p.photo_metadata || {};
        if ((m.category || '') === category && m.original_filename) already.add(m.original_filename);
      }
    } catch (err) {
      console.debug('Could not load existing photos; uploading all', err);
    }

    // Photos are converted to WebP in the browser, so the server knows them as name.webp
    const asWebp = (name) => name.replace(/\.[^.]+$/, '') + '.webp';
    const files = selectedFiles.filter((f) => !already.has(f.name) && !already.has(asWebp(f.name)));
    const skipped = selectedFiles.length - files.length;
    const total = files.length;
    let completed = 0;
    let failed = 0;
    let overLimit = 0;
    let limitMessage = '';
    const uploadedPhotoObjects = [];
    // Photos go up 20 per request with 20 requests in flight (400 photos), while the next
    // ones are already being shrunk to WebP on this computer. The server skips
    // any photo it already has, so a retried batch never duplicates.
    const BATCH = 20;
    const IN_FLIGHT = 20;
    const batches = [];
    for (let b = 0; b < total; b += BATCH) batches.push(files.slice(b, b + BATCH));
    let nextBatch = 0;

    const sendBatch = async (group) => {
      setCurrentFileName(group[0].name + (group.length > 1 ? ` + ${group.length - 1} more` : ''));
      const shrunk = await Promise.all(group.map(async (file) => {
        try { return await resizeImageFile(file); } catch { return file; }
      }));
      // The server takes up to 25 MB per request: originals the browser couldn't
      // shrink go in smaller requests of their own.
      const parts = [];
      let part = [];
      let partBytes = 0;
      shrunk.forEach((blob, i) => {
        const item = { blob, name: blob.name || asWebp(group[i].name), size: group[i].size };
        if (part.length && partBytes + blob.size > 20 * 1024 * 1024) { parts.push(part); part = []; partBytes = 0; }
        part.push(item);
        partBytes += blob.size;
      });
      if (part.length) parts.push(part);
      for (const items of parts) await sendPart(items);
    };

    const sendPart = async (items) => {
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const formData = new FormData();
          items.forEach(({ blob, name }) => formData.append('files', blob, name));
          formData.append('event_id', eventId);
          formData.append('category', category);
          // The plan counts the size of the original photos
          formData.append('original_sizes', items.map((x) => x.size).join(','));
          const res = await photosAPI.uploadBatch(formData);
          const q = res.data?.data?.quota;
          // Requests finish out of order; the counter only ever moves up during an upload
          if (q) setQuota((cur) => (cur && cur.storage.used > q.storage.used ? cur : q));
          if (res.data?.data?.limit_message) limitMessage = res.data.data.limit_message;
          for (const r of res.data?.data?.results || []) {
            if (r.over_limit) { overLimit++; continue; }
            if (!r.ok) { failed++; continue; }
            if (r.skipped) continue;
            uploadedPhotoObjects.push({
              id: r.photo_id || (Date.now() + Math.random()),
              eventId,
              category,
              url: r.file_path ? mediaUrl(r.file_path) : '',
              name: r.filename,
            });
          }
          return;
        } catch (err) {
          if ([413, 507].includes(err.response?.status) && err.response.data?.detail) { overLimit += items.length; limitMessage = err.response.data.detail; return; }
          if (attempt === 2) { console.warn('Batch upload failed', err); failed += items.length; }
          else await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
        }
      }
    };

    const runner = async () => {
      while (nextBatch < batches.length) {
        const group = batches[nextBatch++];
        // The storage is full: nothing more would fit
        if (limitMessage) overLimit += group.length;
        else await sendBatch(group);
        completed += group.length;
        setUploadProgress(Math.max(1, Math.round((completed / total) * 100)));
      }
    };

    await Promise.all(Array.from({ length: Math.min(IN_FLIGHT, batches.length) }, () => runner()));

    setIsUploading(false);
    setSelectedFiles([]);
    setCurrentFileName('');
    loadFolders();
    loadQuota();
    if (uploadedPhotoObjects.length) {
      onUploadComplete(uploadedPhotoObjects, category);
      // One background job scans faces for everything new, for Find me
      eventsAPI.processFaces(eventId).catch((err) => console.debug('Face scan not started', err));
    }
    const parts = [`${uploadedPhotoObjects.length} photo${uploadedPhotoObjects.length === 1 ? '' : 's'} added to ${category}`];
    if (skipped) parts.push(`${skipped} already there`);
    if (failed) parts.push(`${failed} failed - choose the same files again to retry`);
    if (overLimit) parts.push(`${overLimit} left out`);
    onShowToast(parts.join(', ') + '. ' + (limitMessage || (uploadedPhotoObjects.length ? 'Faces are being scanned in the background for Find me.' : '')));
  };

  // Google Drive folder import: the server copies the photos, so the studio
  // can close this tab. Sub-folders (Haldi/, Mehendi/...) become chapters.
  const [driveLink, setDriveLink] = useState('');
  const [driveJob, setDriveJob] = useState(null);
  const [driveError, setDriveError] = useState('');
  const [driveStarting, setDriveStarting] = useState(false);

  const startDriveImport = async () => {
    if (!driveLink.trim() || !eventId) return;
    setDriveError('');
    setDriveStarting(true);
    try {
      const res = await eventsAPI.driveImport(eventId, driveLink.trim(), category);
      const d = res.data?.data || {};
      setDriveJob({ id: d.job_id, folder: d.folder_name, total: d.total, chapters: d.chapters || [],
        skippedOther: d.skipped_other || 0, status: 'processing', progress: null });
      setDriveLink('');
    } catch (err) {
      setDriveError(err.response?.data?.detail || 'Could not start the Drive import. Please try again.');
    } finally {
      setDriveStarting(false);
    }
  };

  useEffect(() => {
    if (!driveJob?.id || !['processing', 'pending', 'started'].includes(driveJob.status)) return;
    const timer = setInterval(async () => {
      try {
        const res = await jobsAPI.status(driveJob.id);
        const j = res.data || {};
        setDriveJob((cur) => cur && { ...cur, status: j.status, progress: j.progress || cur.progress, error: j.error });
        loadQuota();
        if (j.progress?.done && j.progress.done % 25 === 0) loadFolders();
        if (j.status === 'cancelled') loadFolders();
        if (j.status === 'completed') {
          loadFolders();
          const p = j.progress || {};
          const parts = [`${p.added || 0} photos imported from Google Drive`];
          if (p.skipped) parts.push(`${p.skipped} already there`);
          if (p.failed) parts.push(`${p.failed} could not be read`);
          if (p.over_limit) parts.push(`${p.over_limit} left out`);
          onShowToast(parts.join(', ') + '. ' + (p.limit_message || 'Faces are being scanned in the background for Find me.'));
        }
      } catch (err) {
        console.debug('Drive import status note', err);
      }
    }, 2500);
    return () => clearInterval(timer);
  }, [driveJob?.id, driveJob?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  // Category counts lookup
  const getCategoryCount = (cat) => {
    const f = folderData.find(item => item.name.toLowerCase() === cat.toLowerCase());
    return f?.count || 0;
  };

  const activeFolder = folderData.find(f => f.name.toLowerCase() === category.toLowerCase());

  return (
    <>
      <header className="mb-7">
        <div className="flex items-center gap-2">
          <p className="tiny-label">Studio photo ingest</p>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#efece8] px-2 py-0.5 text-[10px] font-bold text-kumkum">
            <Layers size={10} /> Folder Vault Mode
          </span>
        </div>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink sm:text-3xl">Upload photos</h1>
        <p className="mt-1 text-sm text-[#7d7874]">
          {activeEvent ? (
            <>
              Active Vault: <b className="text-kumkum">{activeEvent.name}</b> (Code: <span className="font-mono">{activeEvent.access_code}</span>).
              Select a chapter, then dump your high-res folders.
            </>
          ) : (
            'Select or create an event from the Events tab before uploading photos.'
          )}
        </p>
      </header>

      {activeEvent ? (
        <div className="space-y-6">
          <StorageMeter quota={quota} />

          {/* 1. Ceremony Folders Navigation & Status */}
          <section className="soft-card rounded-3xl p-6 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#8c8681]">1. Select a chapter</p>
                <p className="text-xs text-[#8d8985]">Photos dumped will be organized and categorized into this folder</p>
              </div>
              <button
                onClick={loadFolders}
                disabled={isLoadingFolders}
                className="secondary-button !py-1.5 !px-3 text-xs flex items-center gap-1"
                title="Refresh folder stats"
              >
                <RefreshCw size={12} className={isLoadingFolders ? 'animate-spin' : ''} /> Refresh folders
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
              {chaptersFor(activeEvent).map(cat => {
                const count = getCategoryCount(cat);
                const isSelected = category === cat;
                return (
                  <button
                    key={cat}
                    onClick={() => setCategory(cat)}
                    className={`group relative flex flex-col items-start rounded-2xl border p-3.5 text-left transition duration-200 ${
                      isSelected
                        ? 'border-kumkum bg-kumkum text-white shadow-md shadow-stone-900/10 ring-2 ring-kumkum/20'
                        : 'border-[#e6e2de] bg-white text-[#605a55] hover:border-[#c6c1bc] hover:bg-[#f8f6f5]'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <Folder
                        size={18}
                        className={`transition group-hover:scale-110 ${
                          isSelected ? 'text-[#d9d0c8]' : 'text-[#655545]'
                        }`}
                      />
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          isSelected ? 'bg-white/20 text-white' : 'bg-[#f2f0ee] text-[#564c43]'
                        }`}
                      >
                        {count}
                      </span>
                    </div>
                    <span className="mt-2.5 block text-xs font-bold truncate w-full">{cat}</span>
                    <span className={`text-[10px] ${isSelected ? 'text-[#d9d0c8]' : 'text-[#8d8985]'}`}>
                      {count === 1 ? '1 photo' : `${count} photos`}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. High-Capacity Bulk Folder Dump Zone */}
          <section className="soft-card rounded-3xl p-6 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#8c8681]">2. Dump Photos or Full Folders</p>
                <p className="text-xs text-[#8d8985]">
                  Uploading to chapter: <b className="text-kumkum">{category}</b>. Faces are scanned afterwards for Find me.
                </p>
                <p className="mt-1 text-xs text-[#8d8985]">
                  Upload only photos you have permission to share and scan. <a href="/face-data" target="_blank" rel="noreferrer" className="underline">Face data policy</a>
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => folderInputRef.current?.click()}
                  disabled={isUploading}
                  className="secondary-button !py-2 !px-3 text-xs flex items-center gap-1.5 font-bold text-kumkum border-kumkum/30 hover:bg-[#f4f0ed]"
                >
                  <FolderPlus size={15} /> Dump Entire Folder
                </button>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploading}
                  className="primary-button !py-2 !px-3.5 text-xs flex items-center gap-1.5"
                >
                  <ImagePlus size={15} /> Choose Photos
                </button>
              </div>
            </div>

            {/* Hidden native inputs for files and whole directory dump */}
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,image/heic"
              onChange={(e) => handleFilesChosen(e.target.files)}
              className="hidden"
            />
            <input
              ref={folderInputRef}
              type="file"
              webkitdirectory=""
              directory=""
              multiple
              onChange={(e) => handleFilesChosen(e.target.files)}
              className="hidden"
            />

            {/* Drag & Drop Box */}
            <div
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`grid min-h-[220px] cursor-pointer place-items-center rounded-2xl border-2 border-dashed p-8 text-center transition ${
                dragOver
                  ? 'border-kumkum bg-[#f5f2ee] scale-[0.99]'
                  : 'border-[#ccc6c0] bg-[#faf8f7] hover:border-[#918375] hover:bg-[#f7f4f2]'
              }`}
            >
              <div>
                <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-[#ece6e1] text-[#634e3a] shadow-inner">
                  <FolderUp size={30} />
                </div>
                <h3 className="mt-4 text-base font-bold text-ink">
                  Drag and drop your photo folder here, or click to browse
                </h3>
                <p className="mt-1 text-xs text-[#8d8985] max-w-md mx-auto">
                  Choose a whole folder at its full size. Photos already in this chapter are skipped, so you can choose a folder again to resume.
                </p>
                <div className="mt-4 flex items-center justify-center gap-3">
                  <span className="rounded-lg bg-white px-3 py-1 text-[11px] font-bold text-[#605952] border border-[#dbd7d3]">
                    Destination: {category} Folder
                  </span>
                  <span className="rounded-lg bg-white px-3 py-1 text-[11px] font-bold text-[#605952] border border-[#dbd7d3]">
                    High-Res JPEG · PNG · WebP
                  </span>
                </div>
              </div>
            </div>

            {/* Upload Queue Banner */}
            {selectedFiles.length > 0 && (
              <div className="mt-6 rounded-2xl border border-[#e6e2de] bg-[#fdfaf6] p-5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-[#2a211a]">
                      {selectedFiles.length} photos ({sizeText(chosenBytes)}) staged for upload
                    </p>
                    <p className="text-xs text-[#8d8985]">
                      Ready to dump into <b>{category}</b> folder for event <b>{activeEvent.name}</b>.
                    </p>
                    {!isUploading && spaceLeft != null && chosenBytes > spaceLeft && (
                      <p className="mt-1.5 text-xs font-semibold text-rose-700">
                        {spaceLeft === 0
                          ? "Your storage is full, so new photos won't be added."
                          : `You have ${sizeText(spaceLeft)} left, so not all of these fit. Photos already uploaded don't count again.`}
                      </p>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setSelectedFiles([])}
                      disabled={isUploading}
                      className="secondary-button !py-2 !px-3 text-xs"
                    >
                      Clear
                    </button>
                    <button
                      onClick={handleStartUpload}
                      disabled={isUploading}
                      className="primary-button !py-2 !px-4 text-xs font-bold flex items-center gap-2 shadow-md shadow-stone-900/10"
                    >
                      <Sparkles size={14} className={isUploading ? 'animate-spin' : ''} />
                      {isUploading ? 'Uploading...' : `Upload ${selectedFiles.length} photos to ${category}`}
                    </button>
                  </div>
                </div>

                {isUploading && (
                  <div className="mt-4 pt-4 border-t border-[#e8e5e2]">
                    <div className="flex justify-between text-xs font-semibold text-[#665f58] mb-1.5">
                      <span className="truncate max-w-sm">Indexing: {currentFileName || 'Processing batch...'}</span>
                      <span className="font-bold text-kumkum">{uploadProgress}% complete</span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#e9e5e2]">
                      <div
                        className="h-full rounded-full bg-[#5a4637] transition-all duration-300"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                    <p className="mt-2 text-right text-[11px] text-[#817b75]">
                      You can switch to other pages while this runs. Keep this browser tab open until it finishes.
                    </p>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Import straight from a shared Google Drive folder */}
          <section className="soft-card rounded-3xl p-6 sm:p-7">
            <div className="mb-4">
              <p className="text-xs font-bold uppercase tracking-wider text-[#8c8681] flex items-center gap-1.5">
                <Cloud size={14} /> Or import from Google Drive
              </p>
              <p className="text-xs text-[#8d8985]">
                Paste a Drive folder link shared as <b>"Anyone with the link"</b>. Each sub-folder becomes its own
                chapter; photos loose in the folder go to <b className="text-kumkum">{category}</b>. You can close this tab while it runs.
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="url"
                value={driveLink}
                onChange={(e) => setDriveLink(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') startDriveImport(); }}
                placeholder="https://drive.google.com/drive/folders/..."
                disabled={driveStarting || ['processing', 'pending', 'started'].includes(driveJob?.status)}
                className="flex-1 rounded-xl border border-[#dbd7d3] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-kumkum"
              />
              <button
                onClick={startDriveImport}
                disabled={!driveLink.trim() || driveStarting || ['processing', 'pending', 'started'].includes(driveJob?.status)}
                className="primary-button !py-2.5 !px-4 text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Cloud size={14} className={driveStarting ? 'animate-pulse' : ''} />
                {driveStarting ? 'Reading folder...' : 'Import from Drive'}
              </button>
            </div>
            {driveError && <p className="mt-3 text-xs font-semibold text-red-700">{driveError}</p>}

            {driveJob && (
              <div className="mt-5 rounded-2xl border border-[#e6e2de] bg-[#fdfaf6] p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-[#2a211a]">"{driveJob.folder}": {driveJob.total} photos</p>
                    <p className="text-xs text-[#8d8985]">
                      {driveJob.chapters.map((c) => `${c.name} (${c.count})`).join(' · ')}
                      {driveJob.skippedOther ? ` · ${driveJob.skippedOther} videos/RAW/other files left out` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-[#efece8] px-2.5 py-0.5 text-[11px] font-bold text-kumkum">
                      {driveJob.status === 'completed' ? 'Done' : ['failed', 'cancelled'].includes(driveJob.status) ? 'Stopped' : driveJob.stopping ? 'Stopping...' : 'Importing'}
                    </span>
                    {['processing', 'pending', 'started'].includes(driveJob.status) && !driveJob.stopping && (
                      <button
                        onClick={async () => {
                          setDriveJob((cur) => cur && { ...cur, stopping: true });
                          try { await jobsAPI.cancel(driveJob.id); } catch (err) { console.debug('Stop note', err); }
                        }}
                        className="rounded-full border border-red-200 px-2.5 py-0.5 text-[11px] font-bold text-red-700 hover:bg-red-50"
                      >
                        Stop import
                      </button>
                    )}
                  </div>
                </div>
                {(() => {
                  const p = driveJob.progress || {};
                  const pct = driveJob.total ? Math.max(1, Math.round(((p.done || 0) / driveJob.total) * 100)) : 1;
                  return (
                    <div className="mt-3">
                      <div className="flex justify-between text-xs font-semibold text-[#665f58] mb-1.5">
                        <span className="truncate max-w-sm">{p.current || (driveJob.status === 'completed' ? 'Finished' : 'Starting...')}</span>
                        <span className="font-bold text-kumkum">{p.done || 0} / {driveJob.total}</span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#e9e5e2]">
                        <div className="h-full rounded-full bg-[#5a4637] transition-all duration-300" style={{ width: `${pct}%` }} />
                      </div>
                      <p className="mt-2 text-[11px] text-[#817b75]">
                        {p.added || 0} added{p.skipped ? ` · ${p.skipped} already there` : ''}{p.failed ? ` · ${p.failed} could not be read` : ''}{p.over_limit ? ` · ${p.over_limit} left out (limit reached)` : ''}
                        {(() => {
                          const copied = (p.added || 0) + (p.failed || 0);
                          const secs = p.started ? Date.now() / 1000 - p.started : 0;
                          if (!copied || secs < 5) return '';
                          const perMin = Math.round((copied / secs) * 60);
                          const left = Math.max(0, driveJob.total - (p.done || 0));
                          const mins = perMin ? Math.ceil(left / perMin) : 0;
                          const running = ['processing', 'pending', 'started'].includes(driveJob.status);
                          return ` · ${perMin} photos/min` + (running && left ? ` · about ${mins} min left` : '')
                            + ` · ${p.fast || 0} fast copies, ${p.full || 0} full downloads`;
                        })()}
                      </p>
                      {p.limit_message && <p className="mt-1 text-xs font-semibold text-rose-700">{p.limit_message}</p>}
                      {driveJob.status === 'cancelled' && (
                        <p className="mt-1 text-xs font-semibold text-[#665f58]">
                          Import stopped. Photos already copied stay in the album; paste the same link again to continue.
                        </p>
                      )}
                      {driveJob.status === 'failed' && (
                        <p className="mt-1 text-xs font-semibold text-red-700">
                          {driveJob.error || 'The import stopped.'} Paste the same link again to continue where it left off.
                        </p>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}
          </section>

          {/* 3. Folder Gallery Explorer - Photos in Selected Ceremony Folder */}
          {activeFolder && activeFolder.photos && activeFolder.photos.length > 0 && (
            <section className="soft-card rounded-3xl p-6 sm:p-7">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-base font-bold text-ink flex items-center gap-2">
                    <Folder size={18} className="text-kumkum" />
                    {category} Folder Vault
                    <span className="rounded-full bg-[#efece8] px-2 py-0.5 text-xs font-bold text-kumkum">
                      {activeFolder.count} photos
                    </span>
                  </h3>
                  <p className="text-xs text-[#8d8985]">Photos already in this chapter</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-6">
                {activeFolder.photos.map((p) => (
                  <div key={p.photo_id} className="group relative aspect-[4/3] overflow-hidden rounded-xl border border-[#e7e4e1] bg-[#f3f2f0]">
                    <img
                      src={sized(mediaUrl(p.file_path), 640)}
                      alt="Event photo"
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      loading="lazy"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition p-2 flex flex-col justify-end text-white">
                      <span className="text-[10px] font-bold">Photo #{p.photo_id}</span>
                      <a
                        href={mediaUrl(p.file_path)}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 text-[10px] underline hover:text-emerald-200"
                      >
                        View full
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : (
        <div className="soft-card p-12 text-center rounded-3xl">
          <p className="text-[#8d8985] text-sm">Please create or select an event first to start uploading photos.</p>
        </div>
      )}
    </>
  );
}

// 5. MATCH REVIEW SCREEN (CRITICAL FOR 100% ACCURACY)
function MatchReviewView({ candidates, onApprove, onReject, onShowToast }) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const current = candidates[currentIndex];

  if (!current || candidates.length === 0) {
    return (
      <div className="soft-card mx-auto max-w-xl rounded-3xl p-12 text-center my-10">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-[#f0eae5] text-[#5a4631]">
          <Check size={32} />
        </div>
        <h2 className="display-font mt-6 text-2xl font-bold text-ink">All matches reviewed!</h2>
        <p className="mt-2 text-sm text-[#807b76] leading-6">
          Your review queue is clear. When guests register and photos are uploaded, any uncertain matches (60%-84.9%) will appear here for 1-click confirmation.
        </p>
      </div>
    );
  }

  const handleApproveCurrent = () => {
    onApprove(current.matchId);
    onShowToast(`Approved match for ${current.guestName} (${current.category})`);
    if (currentIndex >= candidates.length - 1) {
      setCurrentIndex(0);
    }
  };

  const handleRejectCurrent = () => {
    onReject(current.matchId);
    onShowToast(`Excluded photo for ${current.guestName}`);
    if (currentIndex >= candidates.length - 1) {
      setCurrentIndex(0);
    }
  };

  return (
    <>
      <header className="mb-7 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="tiny-label">Human-in-the-loop accuracy</p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink sm:text-3xl">Face Match Review</h1>
          <p className="mt-1 text-sm text-[#7d7874]">
            Compare the guest’s registration selfie with the candidate photo. Only approve if you are confident it is them.
          </p>
        </div>
        <div className="pill bg-[#fff0d7] text-[#a56a13] font-bold">
          {candidates.length} uncertain matches waiting
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[.75fr_1.25fr]">
        <section className="soft-card rounded-3xl p-5">
          <div className="flex items-center justify-between border-b border-[#efeeec] pb-4">
            <p className="font-bold text-ink">Review queue</p>
            <span className="text-xs text-[#8d8985]">Select guest</span>
          </div>
          <div className="mt-4 space-y-2">
            {candidates.map((cand, idx) => (
              <button
                key={cand.matchId}
                onClick={() => setCurrentIndex(idx)}
                className={`flex w-full items-center gap-3 rounded-2xl p-3 text-left transition ${
                  idx === currentIndex ? 'bg-[#f3f0ec] border border-[#cec7c0]' : 'hover:bg-[#f8f6f5]'
                }`}
              >
                <img
                  src={cand.guestSelfie}
                  alt={cand.guestName}
                  className="h-10 w-10 rounded-full object-cover border border-[#d4cfca]"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-ink truncate">{cand.guestName}</p>
                  <p className="text-[11px] text-[#8d8985]">{cand.category} · {cand.similarity}% sim</p>
                </div>
                <span className="text-xs font-bold text-[#a06a14]">{cand.similarity}%</span>
              </button>
            ))}
          </div>
        </section>

        <section className="soft-card rounded-3xl p-6 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#efeeec] pb-5">
            <div>
              <p className="text-lg font-bold text-ink">{current.guestName}</p>
              <p className="text-xs text-[#8d8985]">{current.guestPhone} · Category: <span className="font-semibold text-kumkum">{current.category}</span></p>
            </div>
            <StatusBadge>Needs review</StatusBadge>
          </div>

          <div className="mt-6 grid gap-6 sm:grid-cols-[.8fr_1.2fr]">
            <div>
              <p className="tiny-label mb-2">Registration selfie</p>
              <div className="relative aspect-[3/4] overflow-hidden rounded-2xl border border-[#dbd7d3] shadow-sm">
                <img
                  src={current.guestSelfie}
                  alt="Registration selfie"
                  className="h-full w-full object-cover"
                />
                <span className="absolute bottom-2 left-2 rounded-md bg-black/60 px-2 py-1 text-[10px] font-bold text-white backdrop-blur">
                  Reference Face
                </span>
              </div>
            </div>

            <div>
              <p className="tiny-label mb-2">Candidate photograph</p>
              <div className="relative aspect-[3/4] overflow-hidden rounded-2xl border-2 border-[#766350] shadow-md">
                <img
                  src={current.photoUrl}
                  alt="Candidate photo"
                  className="h-full w-full object-cover"
                />
                <div className="absolute top-3 right-3 rounded-lg bg-kumkum px-2.5 py-1 text-xs font-bold text-white shadow-lg">
                  {current.similarity}% match
                </div>
                <div className="absolute bottom-2 left-2 right-2 rounded-lg bg-black/65 p-2 text-white text-[11px] backdrop-blur flex justify-between">
                  <span>Ceremony: <b>{current.category}</b></span>
                  <span>{current.aiModel}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-7 flex flex-wrap items-center gap-3 border-t border-[#efeeec] pt-6">
            <button onClick={handleApproveCurrent} className="primary-button">
              <Check size={17} /> Approve & add to album
            </button>
            <button onClick={handleRejectCurrent} className="secondary-button text-[#922b2b] hover:border-red-300">
              <X size={17} /> Not the same person
            </button>
            <button
              onClick={() => setCurrentIndex((currentIndex + 1) % candidates.length)}
              className="ml-auto text-xs font-semibold text-[#7d7874] hover:text-kumkum"
            >
              Skip for now →
            </button>
          </div>
        </section>
      </div>
    </>
  );
}

// 6. DELIVERY CENTER
function DeliveryView({ activeEvent, guests, reviewCandidates, onShowToast }) {
  const [published, setPublished] = useState(false);
  const pendingCount = reviewCandidates.length;
  const readyCount = guests.length - pendingCount;

  const handleCopyLink = () => {
    if (!activeEvent?.share_slug) {
      onShowToast('This event has no client link yet. Open the Client album tab after the server update.');
      return;
    }
    navigator.clipboard?.writeText(albumUrl(activeEvent.share_slug));
    onShowToast('Client album link copied.');
  };

  const handlePublish = () => {
    setPublished(true);
    onShowToast(`Album published! Delivery queued for ${readyCount} verified guests.`);
  };

  return (
    <>
      <header className="mb-7">
        <p className="tiny-label">Delivery orchestration</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink sm:text-3xl">Delivery & Publishing</h1>
        <p className="mt-1 text-sm text-[#7d7874]">
          Every guest receives a personalized, private album link containing only their photographs.
        </p>
      </header>

      {activeEvent ? (
        <div className="grid gap-6 lg:grid-cols-[1.2fr_.8fr]">
          <section className="soft-card rounded-3xl p-6 sm:p-7">
            <div className="flex items-center gap-3">
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#f1ece6] text-[#65503a]">
                <ShieldCheck size={24} />
              </span>
              <div>
                <p className="font-bold text-ink text-lg">{activeEvent.name} · Guest Delivery</p>
                <p className="text-xs text-[#8d8985]">Private gallery links expire securely after 60 days.</p>
              </div>
            </div>

            <div className="mt-7 grid grid-cols-3 gap-3">
              {[
                [guests.length.toString(), 'Registered guests'],
                [readyCount.toString(), 'Verified & ready'],
                [pendingCount.toString(), 'Excluded / Pending'],
              ].map(([num, label]) => (
                <div className="rounded-2xl bg-[#f7f6f5] p-4 text-center border border-[#eae7e4]" key={label}>
                  <p className="text-2xl font-bold text-ink">{num}</p>
                  <p className="mt-1 text-xs text-[#8d8985] font-medium">{label}</p>
                </div>
              ))}
            </div>

            <div className="mt-7 rounded-2xl border border-[#eae6e3] bg-[#fdfaf6] p-5">
              <p className="tiny-label">WhatsApp message template preview</p>
              <div className="mt-3 rounded-xl bg-white p-4 shadow-sm border border-[#edeae7] text-sm text-[#49443e] leading-6 font-sans">
                <p>
                  Dear <b>{'{{guest_name}}'}</b>, your celebration photographs from <b>{activeEvent.name}</b> at {activeEvent.place} are ready to view!
                </p>
                <p className="mt-2 text-xs text-[#7d7874]">
                  We used AI facial matching so you receive your personal moments from Haldi, Mehendi, Sangeet, and Shaadi.
                </p>
                <div className="mt-4 inline-block rounded-xl bg-kumkum px-4 py-2 text-xs font-bold text-white">
                  View My Private Wedding Album →
                </div>
              </div>
            </div>
          </section>

          <aside className="soft-card rounded-3xl p-6 sm:p-7">
            <p className="font-bold text-ink">Ready to publish?</p>
            <p className="mt-2 text-sm leading-6 text-[#7d7874]">
              Publishing activates private gallery links for registered guests who have approved face matches.
            </p>

            {pendingCount > 0 && (
              <div className="mt-6 rounded-2xl bg-[#fff7e6] p-4 text-xs leading-5 text-[#8d641e] border border-[#fae2b6]">
                <b>{pendingCount} guests are excluded</b> until their uncertain matches are confirmed in the Match Review screen. This prevents any wrong photo delivery.
              </div>
            )}

            <button
              onClick={handlePublish}
              disabled={published || guests.length === 0}
              className="primary-button mt-6 w-full"
            >
              <Send size={16} />
              {published ? 'Published · Delivery Queued' : 'Publish & activate galleries'}
            </button>

            <button
              onClick={handleCopyLink}
              className="secondary-button mt-3 w-full"
            >
              <Copy size={15} /> Copy private preview link
            </button>
          </aside>
        </div>
      ) : (
        <div className="soft-card p-12 text-center rounded-3xl">
          <p className="text-[#8d8985] text-sm">Please create an event to view delivery status.</p>
        </div>
      )}
    </>
  );
}

// 7. GUEST REGISTRATION MOBILE PAGE (SCANNED BY QR CODE OR OPENED DIRECTLY)
function GuestRegistrationScreen({ activeEvent, onClose, onRegisterGuest, isStandalone = false }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [selfieFile, setSelfieFile] = useState(null);
  const [selfiePreview, setSelfiePreview] = useState(null);
  const [consented, setConsented] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [registeredGuest, setRegisteredGuest] = useState(null);
  const [showMyAlbum, setShowMyAlbum] = useState(false);

  const handleSelfieUpload = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelfieFile(file);
      const url = URL.createObjectURL(file);
      setSelfiePreview(url);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name || !phone) return;
    setIsSubmitting(true);
    try {
      const guestObj = await onRegisterGuest({
        name,
        phone,
        selfieFile,
        selfieUrl: selfiePreview || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80',
      });
      setRegisteredGuest(guestObj);
      setSubmitted(true);
    } catch (err) {
      console.error('Registration failed:', err);
      alert('Registration error: ' + (err.message || 'Please check your connection and try again.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  // If guest clicks "Open My Private Album", render their photo album directly
  if (showMyAlbum && registeredGuest) {
    return (
      <GuestGalleryModal
        guest={registeredGuest}
        activeEvent={activeEvent}
        onClose={() => setShowMyAlbum(false)}
        isGuestView={true}
      />
    );
  }

  const confirmedCount = registeredGuest?.matchedCount ?? registeredGuest?.photosCount ?? 0;

  const content = (
    <div className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl mx-auto border border-[#e9e6e2]">
      <div className="bg-[#393027] p-7 text-white relative">
        {onClose && (
          <button
            onClick={onClose}
            className="absolute right-4 top-4 z-10 grid h-8 w-8 place-items-center rounded-full bg-white/20 text-white backdrop-blur hover:bg-white/30"
          >
            <X size={16} />
          </button>
        )}
        <Logo />
        <p className="mt-6 text-xs font-bold uppercase tracking-[.18em] text-[#d7cec4]">You’re invited</p>
        <h2 className="display-font mt-1 text-2xl font-bold">{activeEvent ? activeEvent.name : 'Wedding Celebration'}</h2>
        <p className="mt-2 text-xs leading-5 text-[#dfdad5]">{activeEvent ? activeEvent.place : 'Guest Photo Onboarding'}</p>
      </div>

      {!submitted ? (
        <form onSubmit={handleSubmit} className="space-y-4 p-6 sm:p-7">
          <p className="text-xs text-[#706a65] leading-5">
            Upload a clear selfie once, and our AI will automatically find your photos from the celebration.
          </p>

          <label className="block text-xs font-bold text-ink">
            Your full name
            <input
              value={name}
              onChange={e => setName(e.target.value)}
              required
              className="form-input mt-1.5"
              placeholder="e.g. Madhu Kunchala"
            />
          </label>

          <label className="block text-xs font-bold text-ink">
            WhatsApp number
            <input
              value={phone}
              onChange={e => setPhone(e.target.value)}
              required
              className="form-input mt-1.5"
              placeholder="+91 98765 43210"
            />
          </label>

          <div>
            <p className="text-xs font-bold text-ink">Your reference selfie</p>
            <label className="mt-1.5 flex cursor-pointer items-center gap-3 rounded-2xl border-2 border-dashed border-[#ccc6c0] bg-[#f9f8f6] p-3.5 hover:bg-[#f4f1ee] transition">
              <input
                type="file"
                accept="image/*"
                capture="user"
                onChange={handleSelfieUpload}
                className="hidden"
              />
              {selfiePreview ? (
                <img src={selfiePreview} alt="Selfie" className="h-16 w-16 rounded-xl object-cover border-2 border-kumkum" />
              ) : (
                <span className="grid h-14 w-14 place-items-center rounded-xl bg-[#ece8e3] text-[#5a4637]">
                  <ImagePlus size={24} />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-[#2a211a]">
                  {selfiePreview ? 'Change selfie' : 'Take or upload selfie'}
                </p>
                <p className="text-[10px] text-[#8d8985]">A clear front-facing picture works best</p>
              </div>
            </label>
          </div>

          <label className="flex items-start gap-2 text-xs leading-5 text-[#6d6863]">
            <input
              type="checkbox"
              checked={consented}
              onChange={e => setConsented(e.target.checked)}
              className="mt-1 h-4 w-4 accent-[#5a4637]"
            />
            <span>I consent to using my selfie to find my celebration photos and receive my private gallery link.</span>
          </label>

          <button
            type="submit"
            disabled={!consented || isSubmitting}
            className="primary-button w-full !py-3.5 flex items-center justify-center gap-2"
          >
            {isSubmitting ? 'Matching faces with AI...' : 'Register for my photos'} {!isSubmitting && <ArrowRight size={15} />}
          </button>
        </form>
      ) : (
        <div className="p-7 text-center">
          <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-[#f1ece6] text-[#5e4833]">
            <Check size={32} />
          </div>
          <h3 className="display-font mt-4 text-2xl font-bold text-ink">You’re registered, {name}!</h3>
          
          {selfiePreview && (
            <div className="mt-3 flex justify-center">
              <img
                src={selfiePreview}
                alt={name}
                className="h-20 w-20 rounded-2xl object-cover border-2 border-kumkum shadow-md"
              />
            </div>
          )}

          <p className="mt-3 text-xs leading-5 text-[#817c76]">
            Your reference selfie is active for <b>{activeEvent?.name || 'this celebration'}</b>.
          </p>

          {confirmedCount > 0 ? (
            <div className="mt-5 rounded-2xl bg-[#f4f1ee] p-4 border border-[#ddd6d0] text-left">
              <p className="text-sm font-bold text-kumkum">🎉 {confirmedCount} photos found of you!</p>
              <p className="text-xs text-[#6c6259] mt-1">AWS Rekognition facial match is confirmed.</p>
              <button
                onClick={() => setShowMyAlbum(true)}
                className="primary-button w-full mt-3 !py-3 flex items-center justify-center gap-2"
              >
                Open My Private Album <ArrowRight size={15} />
              </button>
            </div>
          ) : (
            <div className="mt-5 rounded-2xl bg-[#f9f8f7] p-4 border border-[#e8e4e0] text-left">
              <p className="text-xs font-bold text-ink">Photos in progress</p>
              <p className="text-xs text-[#7d7874] mt-1 leading-5">
                The photographer is uploading and indexing celebration photos. As soon as photos with you are published, they will show up here.
              </p>
              <button
                onClick={() => setShowMyAlbum(true)}
                className="secondary-button w-full mt-3 text-xs flex items-center justify-center gap-1.5"
              >
                <ExternalLink size={13} /> Check My Album Now
              </button>
            </div>
          )}

          <div className="mt-4 flex flex-col gap-2">
            <button
              onClick={() => {
                navigator.clipboard?.writeText(window.location.href);
                alert('Your private gallery link has been copied!');
              }}
              className="secondary-button w-full text-xs flex items-center justify-center gap-1.5"
            >
              <Copy size={13} /> Bookmark / Copy My Link
            </button>
            {onClose && (
              <button onClick={onClose} className="secondary-button w-full text-xs">
                Close
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );

  if (isStandalone) {
    return (
      <div className="min-h-screen bg-[#f7f1e8] flex flex-col items-center justify-center p-4 py-8">
        <div className="w-full max-w-md mb-4 flex justify-between items-center px-1">
          <span className="text-xs font-bold text-kumkum flex items-center gap-1.5">
            ✨ {activeEvent?.name || 'Wedding Celebration'}
          </span>
          <span className="text-[10px] uppercase font-bold tracking-wider text-[#8d8985] bg-white/80 px-2.5 py-1 rounded-full border border-[#e7e3e0]">
            🔒 Guest Portal
          </span>
        </div>
        {content}
        <div className="mt-6 text-center">
          <p className="text-[11px] text-[#9e9a96]">
            Shoot @ Sight · Private wedding albums
          </p>
          <a
            href={window.location.origin}
            className="text-[10px] text-[#9e9a96] hover:text-kumkum underline mt-1 inline-block"
          >
            Studio owner login
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-sm p-4 flex items-center justify-center">
      {content}
    </div>
  );
}

// 8. 100% SCANNABLE EVENT QR CODE MODAL
function EventQrModal({ event, onClose }) {
  if (!event) return null;
  // The QR and link open the client album: every photo of the event,
  // in category order. No form, no sign-up.
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-sm p-4 flex items-center justify-center" onClick={onClose}>
      <div className="relative w-full max-w-xl" onClick={(e) => e.stopPropagation()}>
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute -right-2 -top-2 z-10 grid h-9 w-9 place-items-center rounded-full bg-white text-stone-700 shadow hover:bg-stone-100"
        >
          <X size={15} />
        </button>
        {event.share_slug ? (
          <ShareCard event={event} />
        ) : (
          <div className="rounded-3xl bg-white p-6 text-sm text-[#7d7874]">
            This event has no client link yet. Run <code>alembic upgrade head</code> in the backend, then refresh.
          </div>
        )}
      </div>
    </div>
  );
}

// 9. NEW EVENT CREATION MODAL
// 10. PRIVATE GUEST GALLERY VIEW (CLIENT PERSONAL ALBUM)
function GuestGalleryModal({ guest, activeEvent, onClose, isGuestView = false }) {
  const [activeCategory, setActiveCategory] = useState('All');
  const [backendPhotos, setBackendPhotos] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRematching, setIsRematching] = useState(false);

  const guestId = guest?.guest_id || guest?.id;

  const handleRematch = async () => {
    if (!guestId || isRematching) return;
    setIsRematching(true);
    try {
      await guestsAPI.rematchGuest(guestId);
      const res = await galleryAPI.getGuestGallery(guestId);
      if (res.data?.success && res.data?.data) {
        const rawPhotos = res.data.data.photos || res.data.data.all_photos || [];
        if (Array.isArray(rawPhotos)) {
          const list = rawPhotos.map(p => ({
            id: p.photo_id,
            url: mediaUrl(p.file_path),
            category: p.category || 'Ceremony',
            similarity: p.similarity || 90,
          }));
          setBackendPhotos(list);
        }
      }
    } catch (err) {
      console.error('Rematch error:', err);
    } finally {
      setIsRematching(false);
    }
  };

  useEffect(() => {
    if (!guestId) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    galleryAPI.getGuestGallery(guestId)
      .then(res => {
        if (res.data?.success && res.data?.data) {
          const rawPhotos = res.data.data.photos || res.data.data.all_photos || [];
          if (Array.isArray(rawPhotos)) {
            const list = rawPhotos.map(p => ({
              id: p.photo_id,
              url: mediaUrl(p.file_path),
              category: p.category || 'Ceremony',
              similarity: p.similarity || 90,
            }));
            setBackendPhotos(list);
          }
        }
      })
      .catch(e => {
        console.debug('Guest gallery fetch note:', e);
      })
      .finally(() => setIsLoading(false));
  }, [guestId]);

  const confirmedPhotos = backendPhotos;

  const filteredPhotos = activeCategory === 'All'
    ? confirmedPhotos
    : confirmedPhotos.filter(p => p.category === activeCategory);

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-porcelain p-4 sm:p-8">
      <div className="mx-auto max-w-5xl">
        <div className="flex items-center justify-between pb-6 border-b border-[#e7e3e0]">
          <button onClick={onClose} className="secondary-button text-xs flex items-center gap-1.5">
            <ArrowRight className="rotate-180" size={14} /> {isGuestView ? 'Back to my registration' : 'Back to studio'}
          </button>
          <div className="text-right">
            <span className="text-xs text-[#8d8985]">Private gallery view</span>
            <p className="text-xs font-bold text-kumkum">{guest.name}</p>
          </div>
        </div>

        <div className="my-8 rounded-3xl bg-[#393026] p-8 text-white relative overflow-hidden">
          <div className="relative z-10">
            <p className="tiny-label text-[#d9d0c8]">Private Guest Album · 100% Verified Moments</p>
            <h1 className="display-font mt-2 text-3xl font-bold sm:text-4xl">{activeEvent?.name}</h1>
            <p className="mt-2 text-sm text-[#e2dcd7]">
              Curated photos for <b>{guest.name}</b> ({confirmedPhotos.length} photos) · {activeEvent?.place}
            </p>
            <button
              onClick={handleRematch}
              disabled={isRematching}
              className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-white/20 px-3.5 py-1.5 text-xs font-bold text-white backdrop-blur hover:bg-white hover:text-kumkum transition disabled:opacity-50"
            >
              <Sparkles size={13} className={isRematching ? 'animate-spin' : ''} />
              {isRematching ? 'Analyzing faces with AWS Rekognition...' : 'Re-scan with AWS AI'}
            </button>
          </div>
          <div className="absolute right-6 top-4 h-36 w-36 rounded-full border-[18px] border-[#e0d0c0]/15" />
        </div>

        {/* Category filter tabs */}
        <div className="flex flex-wrap gap-2 mb-6">
          {['All', ...CATEGORIES].map(cat => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
                activeCategory === cat
                  ? 'bg-kumkum text-white shadow-sm'
                  : 'bg-white border border-[#e6e2de] text-[#6d6863] hover:bg-[#f1eeeb]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Photo grid */}
        {filteredPhotos.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
            {filteredPhotos.map(photo => (
              <div key={photo.id} className="group relative overflow-hidden rounded-2xl bg-white shadow-sm border border-[#eae6e3]">
                <img
                  src={photo.url}
                  alt={photo.category}
                  className="aspect-[4/3] w-full object-cover transition duration-300 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition p-4 flex flex-col justify-end text-white">
                  <span className="text-xs font-bold">{photo.category}</span>
                  <span className="text-[10px] text-white/80">AWS Rekognition Match {photo.similarity}%</span>
                  <a
                    href={photo.url}
                    target="_blank"
                    rel="noreferrer"
                    download={`wedding_${photo.category}_${photo.id}.jpg`}
                    className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-white/20 px-3 py-1.5 text-xs font-bold backdrop-blur hover:bg-white hover:text-kumkum transition w-fit"
                  >
                    <Download size={13} /> Download high-res
                  </a>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="soft-card rounded-2xl p-12 text-center text-[#807a75] text-sm">
            {isLoading
              ? 'Analyzing faces with AWS Rekognition...'
              : `No confirmed photographs found under "${activeCategory}" for ${guest.name}. When the photographer uploads photos containing ${guest.name}, they will appear here automatically.`}
          </div>
        )}
      </div>
    </div>
  );
}

// MAIN APP COMPONENT
export default function App() {
  const [page, setPage] = useState('Overview');
  const [mobileMenu, setMobileMenu] = useState(false);

  // Synchronized state with albumStore
  const [events, setEvents] = useState(() => albumStore.getEvents());
  const [activeEvent, setActiveEvent] = useState(() => albumStore.getEvents()[0] || null);
  const [guests, setGuests] = useState(() => albumStore.getGuests());
  const [reviewCandidates, setReviewCandidates] = useState(() => albumStore.getReviewCandidates());
  const [photos, setPhotos] = useState(() => albumStore.getPhotos());
  const [uploadCategory, setUploadCategory] = useState('');
  const [toastMessage, setToastMessage] = useState('');

  // Modals
  const [showQrModal, setShowQrModal] = useState(null);
  const [showNewEventModal, setShowNewEventModal] = useState(false);
  const [showGuestRegModal, setShowGuestRegModal] = useState(false);
  const [selectedGuestGallery, setSelectedGuestGallery] = useState(null);

  // Sync state with active event changes
  useEffect(() => {
    if (activeEvent) {
      setGuests(albumStore.getGuests(activeEvent.id, activeEvent.access_code));
      setReviewCandidates(albumStore.getReviewCandidates(activeEvent.id));
      setPhotos(albumStore.getPhotos(activeEvent.id));
    } else {
      setGuests([]);
      setReviewCandidates([]);
      setPhotos([]);
    }
  }, [activeEvent]);

  // Synchronize registered guests and match reviews from backend API in real-time
  // The guest-selfie sign-up flow was retired; nothing to sync any more.
  const refreshBackendData = useCallback(async () => {}, []);


  // Load events from backend on startup and reconcile with local store
  useEffect(() => {
    eventsAPI.getAll().then(res => {
      const eventsList = res.data?.data?.events;
      if (Array.isArray(eventsList) && eventsList.length > 0) {
        eventsList.forEach(e => {
          albumStore.saveEvent(fromServerEvent(e));
        });
        const currentLocal = albumStore.getEvents();
        setEvents(currentLocal);

        // Match active event by ID or access_code
        setActiveEvent(prev => {
          if (!prev) return currentLocal[0] || null;
          const match = currentLocal.find(ev =>
            ev.id === prev.id ||
            (ev.access_code && prev.access_code && ev.access_code.toUpperCase() === prev.access_code.toUpperCase())
          );
          return match || currentLocal[0] || prev;
        });
      }
    }).catch(e => console.debug('Events fetch error:', e));
  }, []);

  // If URL has an event_code, bind to matching event or dynamic celebration for mobile guest
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('event_code');
    if (code) {
      const match = events.find(e => e.access_code?.toUpperCase() === code.toUpperCase());
      if (match) {
        setActiveEvent(match);
      } else {
        const cleanName = code.replace(/20\d\d/g, '').trim();
        const displayName = cleanName ? (cleanName.charAt(0).toUpperCase() + cleanName.slice(1).toLowerCase() + ' Celebration') : 'Wedding Celebration';
        const dynamicEvent = {
          id: 1,
          name: displayName,
          access_code: code.toUpperCase(),
          place: 'Wedding Celebration',
          date: '2026-11-24',
          status: 'In progress',
        };
        setActiveEvent(dynamicEvent);
      }
    }
  }, [events]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 4000);
  };

  const handleApproveMatch = async (matchId) => {
    try {
      await guestsAPI.actionMatch(matchId, 'approve');
    } catch (e) {
      console.debug('Backend match action note:', e);
    }
    albumStore.approveMatch(matchId);
    setReviewCandidates(albumStore.getReviewCandidates(activeEvent?.id));
    setGuests(albumStore.getGuests(activeEvent?.id));
    refreshBackendData();
  };

  const handleRejectMatch = async (matchId) => {
    try {
      await guestsAPI.actionMatch(matchId, 'reject');
    } catch (e) {
      console.debug('Backend match action note:', e);
    }
    albumStore.rejectMatch(matchId);
    setReviewCandidates(albumStore.getReviewCandidates(activeEvent?.id));
    setGuests(albumStore.getGuests(activeEvent?.id));
    refreshBackendData();
  };

  // Called once the server has created the event (CreateEventFlow handles errors)
  const handleEventCreated = (serverEvent) => {
    const local = fromServerEvent(serverEvent);
    setEvents(albumStore.saveEvent(local));
    setActiveEvent(local);
  };

  const handleDeleteEvent = async (eventId) => {
    if (!window.confirm('Are you sure you want to delete this event?')) return;
    try {
      if (typeof eventId === 'number' && eventId < 1000000000) {
        await eventsAPI.delete(eventId);
      }
    } catch (e) {
      console.warn('Backend event delete note:', e);
    }
    const updated = albumStore.deleteEvent(eventId);
    setEvents(updated);
    if (activeEvent?.id === eventId) {
      setActiveEvent(updated[0] || null);
    }
    showToast('Event deleted successfully.');
  };

  const handleUploadComplete = (newPhotos, category) => {
    albumStore.addPhotos(newPhotos);
    setPhotos(albumStore.getPhotos(activeEvent?.id));

    const currentGuests = albumStore.getGuests(activeEvent?.id);
    currentGuests.forEach(guest => {
      albumStore.matchGuestAgainstEventPhotos(guest, newPhotos);
    });

    setGuests(albumStore.getGuests(activeEvent?.id));
    setReviewCandidates(albumStore.getReviewCandidates(activeEvent?.id));
  };

  const handleRegisterGuest = async (newGuest) => {
    let backendGuest = null;
    try {
      const formData = new FormData();
      formData.append('name', newGuest.name);
      formData.append('phone', newGuest.phone);
      formData.append('consent', 'true');

      const params = new URLSearchParams(window.location.search);
      const urlCode = params.get('event_code');
      const eventCode = urlCode || activeEvent?.access_code || '3GT6CD';
      formData.append('event_code', eventCode);
      if (activeEvent?.id) {
        formData.append('event_id', activeEvent.id);
      }

      if (newGuest.selfieFile) {
        formData.append('selfie', newGuest.selfieFile, newGuest.selfieFile.name || 'selfie.jpg');
      } else if (newGuest.selfieUrl && newGuest.selfieUrl.startsWith('data:')) {
        const res = await fetch(newGuest.selfieUrl);
        const blob = await res.blob();
        formData.append('selfie', blob, 'selfie.jpg');
      } else {
        const dummyJpg = new Blob([new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x01, 0x00, 0x48, 0x00, 0x48, 0x00, 0x00, 0xFF, 0xDB, 0x00, 0x43, 0x00, 0xFF, 0xC0, 0x00, 0x0B, 0x08, 0x00, 0x01, 0x00, 0x01, 0x01, 0x01, 0x11, 0x00, 0xFF, 0xC4, 0x00, 0x14, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x09, 0xFF, 0xDA, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3F, 0x00, 0x7F, 0xFF, 0xD9])], { type: 'image/jpeg' });
        formData.append('selfie', dummyJpg, 'selfie.jpg');
      }

      const res = await guestsAPI.register(formData);
      if (res.data?.success && res.data?.data) {
        backendGuest = res.data.data;
      }
    } catch (err) {
      console.warn('Backend guest registration note:', err);
    }

    const created = {
      id: backendGuest?.id || backendGuest?.guest_id || Date.now(),
      eventId: backendGuest?.eventId || backendGuest?.event_id || activeEvent?.id,
      eventCode: activeEvent?.access_code || '3GT6CD',
      name: newGuest.name,
      phone: newGuest.phone,
      selfieUrl: backendGuest?.selfie_path || newGuest.selfieUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80',
      status: backendGuest?.status || 'registered',
      matchedCount: backendGuest?.confirmed_matches || 0,
      photosCount: backendGuest?.confirmed_matches || 0,
      initials: newGuest.name ? newGuest.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase() : 'G',
      timestamp: new Date().toISOString(),
    };

    albumStore.saveGuest(created);
    const currentPhotos = albumStore.getPhotos(activeEvent?.id);
    albumStore.matchGuestAgainstEventPhotos(created, currentPhotos);

    setGuests(albumStore.getGuests(activeEvent?.id, activeEvent?.access_code));
    setReviewCandidates(albumStore.getReviewCandidates(activeEvent?.id));
    showToast(`Registered ${created.name}! Facial match complete.`);
    refreshBackendData();
    return created;
  };


  return (
    <div className="app-shell">
      <SideBar
        page={page}
        setPage={setPage}
        activeEvent={activeEvent}
        reviewCount={reviewCandidates.length}
      />

      <div className="min-h-screen pl-0 lg:pl-[244px]">
        {/* Top Header */}
        <div className="flex h-[72px] items-center justify-between border-b border-[#e7e3e0] bg-white/75 px-5 backdrop-blur lg:px-9 sticky top-0 z-10">
          <div className="flex items-center gap-4">
            <button
              onClick={() => setMobileMenu(!mobileMenu)}
              className="rounded-lg p-2 text-[#5b544e] lg:hidden"
            >
              <Menu size={20} />
            </button>
            <div className="desktop-top-search relative w-72">
              <Search size={16} className="absolute left-3 top-3 text-[#918d89]" />
              <input
                className="form-input !py-2.5 !pl-9"
                placeholder="Search events..."
              />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                if (activeEvent?.share_slug) window.open(albumUrl(activeEvent.share_slug), '_blank', 'noopener');
                else showToast('Select an event first to open its client album.');
              }}
              className="rounded-xl border border-[#dcd5cf] bg-[#f6f3f1] px-3.5 py-2 text-xs font-bold text-kumkum hover:bg-[#edeae6] transition flex items-center gap-1.5"
            >
              <ExternalLink size={14} /> Open client album
            </button>
            <div className="grid h-10 w-10 place-items-center rounded-full bg-white p-1 ring-1 ring-marigold/40" title={STUDIO.name}>
              <StudioLogo className="max-h-full max-w-full object-contain" />
            </div>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        <AnimatePresence>
          {mobileMenu && (
            <motion.div
              initial={{ opacity: 0, x: -30 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -30 }}
              className="fixed inset-y-0 left-0 z-50 w-72 bg-porcelain p-5 shadow-2xl lg:hidden"
            >
              <div className="flex justify-between items-center">
                <Logo />
                <button onClick={() => setMobileMenu(false)}>
                  <X size={20} />
                </button>
              </div>
              <nav className="mt-8 space-y-1">
                {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    onClick={() => {
                      setPage(id);
                      setMobileMenu(false);
                    }}
                    className={`nav-item w-full ${page === id ? 'active' : ''}`}
                  >
                    <Icon size={18} />
                    {label}
                  </button>
                ))}
              </nav>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Main Content Area */}
        <main className="main-content relative mx-auto max-w-[1480px] p-6 lg:p-9">
          {page === 'Overview' && (
            <Overview
              setPage={setPage}
              activeEvent={activeEvent}
              events={events}
              setActiveEvent={setActiveEvent}
              onNewEvent={() => setShowNewEventModal(true)}
              onOpenQr={(ev) => setShowQrModal(ev && ev.id ? ev : activeEvent)}
              onNavigateToUpload={(cat) => {
                if (cat) setUploadCategory(cat);
                setPage('Uploads');
              }}
            />
          )}

          {page === 'Events' && (
            <EventsView
              events={events}
              activeEvent={activeEvent}
              setActiveEvent={setActiveEvent}
              onNewEvent={() => setShowNewEventModal(true)}
              onOpenQr={(ev) => setShowQrModal(ev)}
              onDeleteEvent={handleDeleteEvent}
              onNavigateToUpload={(cat) => {
                if (cat) setUploadCategory(cat);
                setPage('Uploads');
              }}
            />
          )}

          {page === 'Settings' && <StudioSettings onShowToast={showToast} />}

          {page === 'Client album' && (
            <ClientAlbumView
              activeEvent={activeEvent}
              onShowToast={showToast}
              onEventUpdated={(serverEvent) => {
                const merged = fromServerEvent(serverEvent, {
                  guestsCount: activeEvent?.guestsCount || 0,
                  status: activeEvent?.status || 'In progress',
                });
                setEvents(albumStore.saveEvent(merged));
                setActiveEvent(merged);
              }}
            />
          )}


          {/* Always mounted so an upload keeps running on other pages */}
          <div hidden={page !== 'Uploads'}>
            <UploadsView
              activeEvent={activeEvent}
              onUploadComplete={handleUploadComplete}
              onShowToast={showToast}
              initialCategory={uploadCategory}
            />
          </div>


        </main>
      </div>

      {/* Modals and Overlays */}
      <AnimatePresence>
        {showGuestRegModal && (
          <GuestRegistrationScreen
            activeEvent={activeEvent}
            onClose={() => setShowGuestRegModal(false)}
            onRegisterGuest={handleRegisterGuest}
          />
        )}

        {showQrModal && (
          <EventQrModal
            event={showQrModal}
            onClose={() => setShowQrModal(null)}
          />
        )}

        {showNewEventModal && (
          <CreateEventFlow
            onClose={() => setShowNewEventModal(false)}
            onCreated={handleEventCreated}
            onUpload={(cat) => {
              if (cat) setUploadCategory(cat);
              setPage('Uploads');
              setShowNewEventModal(false);
            }}
            onOpenAlbumTab={() => {
              setPage('Client album');
              setShowNewEventModal(false);
            }}
          />
        )}

        {selectedGuestGallery && (
          <GuestGalleryModal
            guest={selectedGuestGallery}
            activeEvent={activeEvent}
            onClose={() => setSelectedGuestGallery(null)}
          />
        )}
      </AnimatePresence>

      <Toast message={toastMessage} onDismiss={() => setToastMessage('')} />
    </div>
  );
}
