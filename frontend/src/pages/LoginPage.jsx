import { useEffect, useState } from 'react';
import { Lock, Mail } from 'lucide-react';
import MadAlbumLogo from '../components/brand/MadAlbumLogo';
import { authAPI, errorText } from '../lib/api';
import { MAD_ALBUM } from '../config/studio';

// Sign-in for studios and the MadTech owner (Mad Album platform theme).
export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    document.title = 'Sign in | Mad Album';
    authAPI.me().then((r) => {
      const me = r.data?.data;
      if (me?.home) window.location.replace(me.home);
    }).catch(() => {});
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const r = await authAPI.login(email.trim(), password);
      window.location.replace(r.data?.data?.redirect || '/admin');
    } catch (err) {
      setError(errorText(err, 'Could not sign in. Check your connection and try again.'));
      setBusy(false);
    }
  };

  return (
    <div className="min-h-[100svh] bg-mt-mist font-sans text-mt-navy">
      <div className="grid min-h-[100svh] lg:grid-cols-[1.1fr_1fr]">
        <div className="relative hidden overflow-hidden bg-mt-navy lg:block">
          <div className="absolute -left-24 top-24 h-80 w-80 rounded-full bg-mt-blue/40 blur-3xl" />
          <div className="absolute bottom-10 right-0 h-72 w-72 rounded-full bg-mt-sky/25 blur-3xl" />
          <div className="relative flex h-full flex-col items-start justify-between p-12 text-white xl:px-20">
            <MadAlbumLogo light className="h-10" />
            <div>
              <h1 className="max-w-md text-[2.6rem] font-bold leading-[1.1]">
                Wedding albums your clients <span className="text-mt-sky">love to open.</span>
              </h1>
              <p className="mt-5 max-w-md text-[15px] leading-relaxed text-white/70">
                Upload by chapter, share one link, and let every guest find their own photos with a selfie.
                Your studio's name, logo and colours on every album.
              </p>
            </div>
            <p className="text-xs text-white/50">{MAD_ALBUM.by} · {MAD_ALBUM.tagline}</p>
          </div>
        </div>

        <div className="flex items-center justify-center px-6 py-12">
          <form onSubmit={submit} className="w-full max-w-sm">
            <MadAlbumLogo className="h-9 lg:hidden" />
            <h2 className="mt-8 text-2xl font-bold lg:mt-0">Sign in</h2>
            <p className="mt-1.5 text-sm text-mt-ink/60">Studio accounts and Mad Album owners.</p>

            <label className="mt-8 block text-xs font-semibold text-mt-ink/70" htmlFor="email">Email</label>
            <div className="relative mt-1.5">
              <Mail size={16} className="absolute left-3.5 top-3.5 text-mt-ink/40" />
              <input
                id="email" type="email" autoComplete="username" required value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-mt-ink/15 bg-white py-3 pl-10 pr-3 text-sm outline-none focus:border-mt-blue focus:ring-4 focus:ring-mt-blue/15"
              />
            </div>

            <label className="mt-5 block text-xs font-semibold text-mt-ink/70" htmlFor="password">Password</label>
            <div className="relative mt-1.5">
              <Lock size={16} className="absolute left-3.5 top-3.5 text-mt-ink/40" />
              <input
                id="password" type="password" autoComplete="current-password" required value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-mt-ink/15 bg-white py-3 pl-10 pr-3 text-sm outline-none focus:border-mt-blue focus:ring-4 focus:ring-mt-blue/15"
              />
            </div>

            {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

            <button
              type="submit" disabled={busy}
              className="mt-6 w-full rounded-xl bg-gradient-to-r from-mt-blue to-mt-sky py-3 text-sm font-bold text-white shadow-lg shadow-mt-blue/25 transition hover:brightness-110 disabled:opacity-60"
            >
              {busy ? 'Signing in…' : 'Sign in'}
            </button>
            <a href="/register" className="mt-3 block w-full rounded-xl border border-mt-ink/20 bg-white py-3 text-center text-sm font-bold text-mt-navy hover:border-mt-blue">
              New studio? Register
            </a>

            <p className="mt-8 text-center text-xs text-mt-ink/50">
              Forgot your password? Write to <a className="font-semibold text-mt-blue" href={`mailto:${MAD_ALBUM.email}?subject=Mad%20Album%20password`}>{MAD_ALBUM.email}</a>
            </p>
            <p className="mt-3 text-center text-xs text-mt-ink/50">
              By signing in you agree to the <a className="underline" href="/terms">Terms</a> and <a className="underline" href="/privacy">Privacy policy</a>.
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}
