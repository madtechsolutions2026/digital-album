import { useEffect, useRef, useState } from 'react';
import { Check, HardDrive, ImagePlus, KeyRound, Link2, Palette, Phone } from 'lucide-react';
import { studioAPI, errorText } from '../../lib/api';
import { THEME_PRESETS, STUDIO, applyStudio, applyTheme } from '../../config/studio';

const CONTACT_FIELDS = [
  { key: 'whatsapp', label: 'WhatsApp number', placeholder: '919900000000 (with country code)' },
  { key: 'phone', label: 'Phone', placeholder: '+91 99000 00000' },
  { key: 'email', label: 'Email', placeholder: 'hello@yourstudio.com' },
  { key: 'instagram', label: 'Instagram', placeholder: 'yourstudio' },
  { key: 'website', label: 'Website', placeholder: 'https://yourstudio.com' },
];

function Section({ icon: Icon, title, sub, children }) {
  return (
    <section className="rounded-2xl border border-[#e6e2de] bg-white p-6">
      <div className="flex items-start gap-3">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-porcelain text-kumkum"><Icon size={18} /></span>
        <div>
          <h2 className="text-[15px] font-bold text-ink">{title}</h2>
          {sub && <p className="mt-0.5 text-xs text-[#7d7874]">{sub}</p>}
        </div>
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="text-xs font-semibold text-[#6d6863]">{label}</span>
      <div className="mt-1.5">{children}</div>
    </label>
  );
}

function fmtBytes(b) {
  if (b >= 1024 ** 3) return `${(b / 1024 ** 3).toFixed(1)} GB`;
  return `${Math.max(0, Math.round(b / 1024 ** 2))} MB`;
}

// Live preview of an album cover in the chosen colours
function Preview({ theme, name, tagline }) {
  return (
    <div className="overflow-hidden rounded-2xl ring-1 ring-black/5" style={{ background: theme.paper }}>
      <div className="px-5 pb-6 pt-5">
        <div className="flex items-center gap-2">
          <span className="h-6 w-6 rounded-full" style={{ background: theme.ink }} />
          <span className="text-xs font-bold" style={{ color: theme.ink }}>{name || 'Your studio'}</span>
        </div>
        <p className="mt-6 text-[10px] font-bold uppercase tracking-[0.25em]" style={{ color: theme.accent }}>The wedding of</p>
        <p className="mt-1 font-display text-[1.7rem] leading-tight" style={{ color: theme.ink }}>Ananya &amp; Rohan</p>
        <div className="mt-3 h-px w-16" style={{ background: theme.accent }} />
        <p className="mt-3 text-[11px]" style={{ color: theme.ink, opacity: 0.7 }}>{tagline || 'Photographs by your studio'}</p>
        <span className="mt-4 inline-block rounded-full px-4 py-2 text-[11px] font-bold" style={{ background: theme.ink, color: theme.paper }}>
          Find my photos
        </span>
      </div>
    </div>
  );
}

export default function StudioSettings({ onShowToast }) {
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(null);
  const [usage, setUsage] = useState(null);
  const [limitMb, setLimitMb] = useState(0);
  const [saving, setSaving] = useState(false);
  const [logoBusy, setLogoBusy] = useState(false);
  const [pw, setPw] = useState({ current: '', next: '' });
  const [pwBusy, setPwBusy] = useState(false);
  const fileRef = useRef(null);

  useEffect(() => {
    studioAPI.me().then((r) => {
      const d = r.data.data;
      setForm({
        name: d.studio.name,
        tagline: d.studio.tagline || '',
        logo: d.studio.logo || '',
        theme: { ...THEME_PRESETS[0], ...(d.studio.theme || {}) },
        contact: { ...Object.fromEntries(CONTACT_FIELDS.map((f) => [f.key, ''])), ...(d.studio.contact || {}) },
      });
      setUsage(d.usage);
      setLimitMb(d.studio.storage_limit_mb || 0);
      setLoading(false);
    }).catch((e) => onShowToast?.(errorText(e)));
  }, [onShowToast]);

  // Preview the theme on the whole console while choosing
  useEffect(() => {
    if (form?.theme) applyTheme(form.theme);
  }, [form?.theme]);
  // Leaving the page without saving puts the saved theme back
  useEffect(() => () => applyTheme(STUDIO.theme), []);

  if (loading || !form) return <p className="p-6 text-sm text-[#7d7874]">Loading studio settings…</p>;

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const setTheme = (patch) => set({ theme: { ...form.theme, ...patch } });

  const save = async () => {
    setSaving(true);
    try {
      const { ink, accent, paper } = form.theme;
      const r = await studioAPI.updateBranding({
        name: form.name, tagline: form.tagline, theme: { ink, accent, paper }, contact: form.contact,
      });
      applyStudio(r.data.data.studio);
      set({ contact: { ...form.contact, ...r.data.data.studio.contact } });
      onShowToast?.('Studio settings saved. New albums and links use them right away.');
    } catch (e) {
      onShowToast?.(errorText(e));
    } finally {
      setSaving(false);
    }
  };

  const uploadLogo = async (file) => {
    if (!file) return;
    setLogoBusy(true);
    try {
      const r = await studioAPI.uploadLogo(file);
      set({ logo: r.data.data.logo });
      STUDIO.logo = r.data.data.logo;
      onShowToast?.('Logo updated.');
    } catch (e) {
      onShowToast?.(errorText(e));
    } finally {
      setLogoBusy(false);
    }
  };

  const changePassword = async (e) => {
    e.preventDefault();
    setPwBusy(true);
    try {
      await studioAPI.changePassword(pw.current, pw.next);
      setPw({ current: '', next: '' });
      onShowToast?.('Password changed. Other devices have been signed out.');
    } catch (err) {
      onShowToast?.(errorText(err));
    } finally {
      setPwBusy(false);
    }
  };

  const usedPct = limitMb ? Math.min(100, Math.round((usage.bytes / (limitMb * 1024 * 1024)) * 100)) : 0;
  const activePreset = THEME_PRESETS.find((p) => p.ink === form.theme.ink && p.accent === form.theme.accent && p.paper === form.theme.paper);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="tiny-label">Mad Album</p>
          <h1 className="display-font mt-1 text-[2rem] leading-none text-ink">Studio settings</h1>
          <p className="mt-2 text-sm text-[#7d7874]">Your name, logo and colours appear on every client album.</p>
        </div>
        <button onClick={save} disabled={saving} className="rounded-xl bg-ink px-5 py-2.5 text-sm font-bold text-porcelain shadow-sm hover:opacity-90 disabled:opacity-50">
          {saving ? 'Saving…' : 'Save changes'}
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <Section icon={ImagePlus} title="Studio name & logo" sub="Shown at the top of every album and in your console.">
            <div className="flex items-center gap-4">
              <div className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-2xl bg-porcelain ring-1 ring-[#e6e2de]">
                {form.logo ? <img src={form.logo} alt="" className="max-h-full max-w-full object-contain p-2" />
                  : <span className="text-[10px] text-[#a3a09c]">No logo</span>}
              </div>
              <div>
                <button type="button" onClick={() => fileRef.current?.click()} disabled={logoBusy}
                  className="rounded-xl border border-[#dcd5cf] bg-white px-4 py-2 text-xs font-bold text-kumkum hover:bg-porcelain disabled:opacity-50">
                  {logoBusy ? 'Uploading…' : form.logo ? 'Change logo' : 'Upload logo'}
                </button>
                <p className="mt-1.5 text-[11px] text-[#8d8985]">PNG with a transparent background looks best. Up to 5 MB.</p>
                <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden"
                  onChange={(e) => uploadLogo(e.target.files?.[0])} />
              </div>
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <Field label="Studio name">
                <input className="form-input" value={form.name} maxLength={120} onChange={(e) => set({ name: e.target.value })} />
              </Field>
              <Field label="Tagline">
                <input className="form-input" value={form.tagline} maxLength={200} placeholder="Wedding photographers & filmmakers"
                  onChange={(e) => set({ tagline: e.target.value })} />
              </Field>
            </div>
          </Section>

          <Section icon={Palette} title="Theme" sub="Pick a look, or set your own three colours.">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {THEME_PRESETS.map((p) => (
                <button key={p.id} type="button" onClick={() => setTheme({ ink: p.ink, accent: p.accent, paper: p.paper })}
                  className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition ${activePreset?.id === p.id ? 'border-ink ring-2 ring-ink/15' : 'border-[#e6e2de] hover:border-[#cfc8c1]'}`}>
                  <span className="flex -space-x-1.5">
                    {[p.ink, p.accent, p.paper].map((c) => <span key={c} className="h-5 w-5 rounded-full ring-2 ring-white" style={{ background: c }} />)}
                  </span>
                  <span className="flex-1 text-ink">{p.label}</span>
                  {activePreset?.id === p.id && <Check size={14} className="text-ink" />}
                </button>
              ))}
            </div>
            <div className="mt-5 grid grid-cols-3 gap-3">
              {[['ink', 'Headings & buttons'], ['accent', 'Highlights'], ['paper', 'Background']].map(([k, label]) => (
                <label key={k} className="block">
                  <span className="text-[11px] font-semibold text-[#6d6863]">{label}</span>
                  <span className="mt-1.5 flex items-center gap-2 rounded-xl border border-[#e6e2de] px-2 py-1.5">
                    <input type="color" value={form.theme[k]} onChange={(e) => setTheme({ [k]: e.target.value })}
                      className="h-7 w-7 cursor-pointer rounded border-0 bg-transparent p-0" />
                    <span className="font-mono text-[11px] text-[#6d6863]">{form.theme[k]}</span>
                  </span>
                </label>
              ))}
            </div>
          </Section>

          <Section icon={Phone} title="Contact buttons" sub="Shown at the end of every album. Leave a field empty to hide its button.">
            <div className="grid gap-4 sm:grid-cols-2">
              {CONTACT_FIELDS.map((f) => (
                <Field key={f.key} label={f.label}>
                  <input className="form-input" value={form.contact[f.key] || ''} placeholder={f.placeholder}
                    onChange={(e) => set({ contact: { ...form.contact, [f.key]: e.target.value } })} />
                </Field>
              ))}
            </div>
          </Section>
        </div>

        <div className="space-y-6">
          <div className="lg:sticky lg:top-24 space-y-6">
            <div>
              <p className="tiny-label mb-2">Preview</p>
              <Preview theme={form.theme} name={form.name} tagline={form.tagline} />
            </div>

            <Section icon={Link2} title="Your album links" sub="Every album you share starts with:">
              <p className="break-all rounded-xl bg-porcelain px-3 py-2.5 font-mono text-[12px] text-kumkum">
                {window.location.host}/<b>{STUDIO.slug}</b>/…
              </p>
            </Section>

            <Section icon={HardDrive} title="Storage" sub={`${usage.events} events · ${usage.photos.toLocaleString('en-IN')} photos`}>
              <div className="h-2.5 overflow-hidden rounded-full bg-porcelain">
                <div className={`h-full rounded-full ${usedPct > 90 ? 'bg-red-500' : 'bg-marigold'}`} style={{ width: `${usedPct}%` }} />
              </div>
              <p className="mt-2 text-xs text-[#7d7874]">
                {fmtBytes(usage.bytes)} used{limitMb ? ` of ${fmtBytes(limitMb * 1024 * 1024)}` : ''}
                {usedPct > 90 && ' · nearly full: delete old events or ask MadTech for more space'}
              </p>
            </Section>

            <Section icon={KeyRound} title="Password" sub="Changing it signs out every other device.">
              <form onSubmit={changePassword} className="space-y-3">
                <input className="form-input" type="password" autoComplete="current-password" placeholder="Current password"
                  value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} required />
                <input className="form-input" type="password" autoComplete="new-password" placeholder="New password (10+ characters)"
                  minLength={10} value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} required />
                <button type="submit" disabled={pwBusy}
                  className="rounded-xl border border-[#dcd5cf] bg-white px-4 py-2 text-xs font-bold text-kumkum hover:bg-porcelain disabled:opacity-50">
                  {pwBusy ? 'Changing…' : 'Change password'}
                </button>
              </form>
            </Section>
          </div>
        </div>
      </div>
    </div>
  );
}
