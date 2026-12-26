import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, MailCheck, MessageCircle } from 'lucide-react';
import { PAGES } from '../content/seo';
import MadAlbumLogo from '../components/brand/MadAlbumLogo';
import { authAPI, errorText } from '../lib/api';

const WHATSAPP = `https://wa.me/917095682464?text=${encodeURIComponent('Hi Madhu, I would like to register my studio on Mad Album.')}`;
const input = 'mt-1.5 w-full rounded-xl border border-mt-ink/20 bg-white px-3.5 py-3 text-base outline-none focus:border-mt-blue focus:ring-4 focus:ring-mt-blue/15 sm:text-sm';
const label = 'block text-xs font-semibold text-mt-ink/80';
const button = 'w-full rounded-xl bg-mt-blue py-3 text-sm font-bold text-white transition hover:brightness-110 disabled:opacity-60';

function Problem({ children }) {
  return children ? <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{children}</p> : null;
}

// Step 2: the 6-digit code from the email
function EnterCode({ pending, onBack }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [wait, setWait] = useState(pending.resend_seconds);
  const box = useRef(null);

  useEffect(() => { box.current?.focus(); }, []);
  useEffect(() => {
    if (wait <= 0) return undefined;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const verify = async (value) => {
    setBusy(true);
    setError('');
    setNote('');
    try {
      const r = await authAPI.verifyRegister(pending.email, pending.token, value);
      window.location.replace(r.data?.data?.redirect || '/admin');
    } catch (err) {
      setError(errorText(err, 'Could not check the code. Please try again.'));
      setCode('');
      setBusy(false);
      box.current?.focus();
    }
  };
  const type = (e) => {
    const value = e.target.value.replace(/\D/g, '').slice(0, 6);
    setCode(value);
    if (value.length === 6 && !busy) verify(value);
  };
  const resend = async () => {
    setError('');
    try {
      await authAPI.resendRegister(pending.email, pending.token);
      setNote('A new code is on its way. The old one no longer works.');
      setWait(pending.resend_seconds);
    } catch (err) {
      setError(errorText(err));
    }
  };

  return (
    <form onSubmit={(e) => { e.preventDefault(); if (code.length === 6) verify(code); }} className="space-y-5">
      <div>
        <MailCheck size={30} className="text-mt-blue" />
        <h1 className="mt-4 text-2xl font-bold">Check your email</h1>
        <p className="mt-2 text-sm leading-relaxed text-mt-ink/75">
          We sent a 6-digit code to <b className="break-all">{pending.email}</b>. It works for {pending.minutes} minutes. Look in Spam if you don't see it.
        </p>
      </div>
      <label className={label}>6-digit code
        <input ref={box} value={code} onChange={type} readOnly={busy} inputMode="numeric" autoComplete="one-time-code" placeholder="000000"
          className={`${input} text-center !text-2xl font-bold tracking-[0.4em] tabular-nums placeholder:text-mt-ink/25`} />
      </label>
      <Problem>{error}</Problem>
      {note && <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{note}</p>}
      <button type="submit" disabled={busy || code.length < 6} className={button}>{busy ? 'Checking…' : 'Finish registration'}</button>
      <div className="flex items-center justify-between text-sm">
        <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 py-2 font-semibold text-mt-ink/75 hover:text-mt-navy"><ArrowLeft size={15} /> Change email</button>
        <button type="button" onClick={resend} disabled={wait > 0} className="py-2 font-semibold tabular-nums text-mt-blue disabled:text-mt-ink/60">
          {wait > 0 ? `New code in ${wait}s` : 'Send a new code'}
        </button>
      </div>
    </form>
  );
}

// A new studio registers itself: details, then the code from its email.
export default function RegisterPage() {
  const [info, setInfo] = useState(null); // { open, trial_storage }
  const [f, setF] = useState({ studio_name: '', name: '', email: '', password: '', accept_terms: false });
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (key) => (e) => setF({ ...f, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  useEffect(() => {
    document.title = PAGES['/register'].title;
    authAPI.me().then((r) => { if (r.data?.data?.home) window.location.replace(r.data.data.home); }).catch(() => {});
    authAPI.registerInfo().then((r) => setInfo(r.data.data)).catch(() => setInfo({ open: false }));
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const r = await authAPI.register(f);
      setPending(r.data.data);
    } catch (err) {
      setError(errorText(err, 'Could not register. Check your connection and try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-[100svh] bg-mt-mist font-sans text-mt-navy">
      <div className="mx-auto w-full max-w-md px-5 py-8 sm:py-12">
        <a href="/" aria-label="Mad Album home" className="inline-block"><MadAlbumLogo className="h-9" /></a>
        <div className="mt-7 rounded-2xl bg-white p-6 shadow-lg shadow-mt-navy/5 sm:p-8">
          {pending ? <EnterCode pending={pending} onBack={() => setPending(null)} />
            : info && !info.open ? (
              <div>
                <h1 className="text-2xl font-bold">Register your studio</h1>
                <p className="mt-2 text-sm leading-relaxed text-mt-ink/75">Online registration is not open right now. Send us a message and we will set up your studio.</p>
                <a href={WHATSAPP} target="_blank" rel="noreferrer" className={`${button} mt-6 flex items-center justify-center gap-2`}><MessageCircle size={16} /> WhatsApp us</a>
              </div>
            ) : (
              <form onSubmit={submit} className="space-y-4">
                <div className="pb-1">
                  <h1 className="text-2xl font-bold">Register your studio</h1>
                  <p className="mt-2 min-h-[2.6rem] text-sm leading-relaxed text-mt-ink/75">
                    {info && `Start free with ${info.trial_storage} of storage. No card needed.`} We will email you a code to confirm your address.
                  </p>
                </div>
                <label className={label}>Studio name
                  <input className={input} required minLength={2} maxLength={120} autoComplete="organization" value={f.studio_name} onChange={set('studio_name')} />
                </label>
                <label className={label}>Your name
                  <input className={input} required minLength={2} maxLength={120} autoComplete="name" value={f.name} onChange={set('name')} />
                </label>
                <label className={label}>Email
                  <input className={input} type="email" required maxLength={254} autoComplete="username" value={f.email} onChange={set('email')} />
                </label>
                <label className={label}>Password
                  <input className={input} type="password" required minLength={10} maxLength={200} autoComplete="new-password" aria-describedby="pw-hint" value={f.password} onChange={set('password')} />
                  <span id="pw-hint" className="mt-1.5 block font-normal text-mt-ink/70">At least 10 characters</span>
                </label>
                <label className="flex items-start gap-3 py-1 text-sm leading-snug text-mt-ink/80">
                  <input type="checkbox" required checked={f.accept_terms} onChange={set('accept_terms')} className="mt-0.5 h-5 w-5 shrink-0 accent-[#1f4fe0]" />
                  <span>
                    I agree to the <a href="/terms" target="_blank" rel="noreferrer" className="font-semibold text-mt-blue underline underline-offset-2">Terms</a> and <a href="/privacy" target="_blank" rel="noreferrer" className="font-semibold text-mt-blue underline underline-offset-2">Privacy policy</a>. I will upload only photos I have permission to share and scan.
                  </span>
                </label>
                <Problem>{error}</Problem>
                <button type="submit" disabled={busy || !info} className={button}>{busy ? 'Sending code…' : 'Send code to my email'}</button>
              </form>
            )}
        </div>
        <p className="mt-6 text-center text-sm text-mt-ink/75">Already registered? <a href="/login" className="font-semibold text-mt-blue">Sign in</a></p>
      </div>
    </div>
  );
}
