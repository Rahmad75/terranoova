import { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
} from 'firebase/auth';
import { ArrowLeft, Eye, EyeOff, Loader2, Lock, Mail } from 'lucide-react';
import { auth, googleProvider } from '../firebase';

type AuthMode = 'login' | 'register' | 'reset';

function mapAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : '';

  switch (code) {
    case 'auth/invalid-email':
      return 'Format email tidak valid.';
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
      return 'Email atau password salah.';
    case 'auth/email-already-in-use':
      return 'Email ini sudah terdaftar. Silakan masuk.';
    case 'auth/weak-password':
      return 'Password terlalu lemah (minimal 6 karakter).';
    case 'auth/too-many-requests':
      return 'Terlalu banyak percobaan. Coba lagi beberapa saat.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Login Google dibatalkan.';
    case 'auth/popup-blocked':
      return 'Popup login diblokir browser. Izinkan popup lalu coba lagi.';
    case 'auth/network-request-failed':
      return 'Koneksi internet bermasalah. Periksa jaringanmu.';
    case 'auth/operation-not-allowed':
      return 'Metode login ini belum diaktifkan di Firebase Console.';
    default:
      return 'Gagal masuk. Silakan coba lagi.';
  }
}

export function AuthScreen() {
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setErrorMsg(null);
    setInfoMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setErrorMsg('Masukkan alamat email terlebih dahulu.');
      return;
    }

    setErrorMsg(null);
    setInfoMsg(null);
    setIsLoading(true);
    try {
      if (mode === 'reset') {
        await sendPasswordResetEmail(auth, cleanEmail);
        setInfoMsg('Email pemulihan password sudah dikirim. Cek kotak masuk atau folder spam.');
      } else if (mode === 'register') {
        if (password.length < 6) {
          setErrorMsg('Password minimal 6 karakter.');
          setIsLoading(false);
          return;
        }
        await createUserWithEmailAndPassword(auth, cleanEmail, password);
      } else {
        if (!password) {
          setErrorMsg('Masukkan password terlebih dahulu.');
          setIsLoading(false);
          return;
        }
        await signInWithEmailAndPassword(auth, cleanEmail, password);
      }
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setIsGoogleLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const busy = isLoading || isGoogleLoading;

  return (
    <main className="min-h-dvh w-full flex items-center justify-center p-4 bg-gradient-to-br from-sky-100 via-[#eef8fc] to-teal-100">
      <div className="w-full max-w-md rounded-3xl bg-white/95 backdrop-blur-md shadow-[0_22px_60px_rgba(15,23,42,0.14)] border border-white p-6 flex flex-col gap-5 animate-sheet-up">
        {/* Brand Header */}
        <div className="text-center flex flex-col items-center">
          <div className="w-16 h-16 rounded-2xl bg-white shadow-[0_8px_24px_rgba(14,165,233,0.18)] border border-sky-100 overflow-hidden flex items-center justify-center mb-3">
            <img
              src="/favicon.png"
              alt="Terranoova"
              className="w-14 h-14 object-contain"
            />
          </div>
          <h1 className="text-[22px] font-extrabold tracking-tight text-slate-900">
            Terranoova
          </h1>
          <p className="mt-1 text-[12.5px] text-slate-500">
            {mode === 'reset'
              ? 'Masukkan emailmu untuk mengatur ulang password.'
              : 'Jelajahi 195 negara & bangun rumah pertamamu.'}
          </p>
        </div>

        {/* Mode Switcher (Masuk / Daftar) */}
        {mode !== 'reset' ? (
          <div className="grid grid-cols-2 p-1 rounded-2xl bg-slate-100 border border-slate-200/70">
            <button
              type="button"
              disabled={busy}
              onClick={() => switchMode('login')}
              className={`h-10 rounded-xl text-[13px] font-extrabold transition-all cursor-pointer ${
                mode === 'login'
                  ? 'bg-white text-teal-800 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              Masuk
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => switchMode('register')}
              className={`h-10 rounded-xl text-[13px] font-extrabold transition-all cursor-pointer ${
                mode === 'register'
                  ? 'bg-white text-teal-800 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              Daftar
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => switchMode('login')}
            className="self-start inline-flex items-center gap-1.5 text-[12.5px] font-bold text-teal-700 hover:text-teal-900 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Kembali ke Masuk
          </button>
        )}

        {/* Email / Password Form */}
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label
              htmlFor="auth-email"
              className="block text-[12px] font-bold text-slate-700 mb-1.5"
            >
              Email
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="nama@email.com"
                disabled={busy}
                className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-slate-100/90 border border-slate-200/80 text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:bg-white transition-all"
              />
            </div>
          </div>

          {mode !== 'reset' && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="auth-password"
                  className="block text-[12px] font-bold text-slate-700"
                >
                  Password
                </label>
                {mode === 'login' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => switchMode('reset')}
                    className="text-[11.5px] font-bold text-teal-700 hover:text-teal-900 cursor-pointer"
                  >
                    Lupa password?
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder={mode === 'register' ? 'Minimal 6 karakter' : 'Masukkan password'}
                  disabled={busy}
                  className="w-full h-11 pl-10 pr-11 rounded-xl bg-slate-100/90 border border-slate-200/80 text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:bg-white transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          {errorMsg && (
            <p
              role="alert"
              className="text-[12px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2"
            >
              {errorMsg}
            </p>
          )}

          {infoMsg && (
            <p
              role="status"
              className="text-[12px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2"
            >
              {infoMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full h-12 rounded-2xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 active:scale-[0.98] disabled:opacity-65 text-white text-[14.5px] font-extrabold shadow-[0_8px_22px_rgba(13,148,136,0.28)] flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            {isLoading && <Loader2 className="w-4 h-4 animate-spin" />}
            {mode === 'login'
              ? 'Masuk'
              : mode === 'register'
                ? 'Buat Akun'
                : 'Kirim Email Pemulihan'}
          </button>
        </form>

        {/* Google Login */}
        {mode !== 'reset' && (
          <>
            <div className="flex items-center gap-3">
              <div className="flex-1 h-px bg-slate-200" />
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                atau
              </span>
              <div className="flex-1 h-px bg-slate-200" />
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleGoogleLogin}
              className="w-full h-11 rounded-2xl bg-white hover:bg-slate-50 active:scale-[0.98] disabled:opacity-65 border border-slate-200 shadow-xs text-[13.5px] font-bold text-slate-800 flex items-center justify-center gap-2.5 transition-all cursor-pointer"
            >
              {isGoogleLoading ? (
                <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
              ) : (
                <svg className="w-4.5 h-4.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
              )}
              Masuk dengan Google
            </button>

            <p className="text-center text-[11px] text-slate-400 leading-relaxed">
              Email akunmu disimpan privat dan tidak pernah ditampilkan ke pemain lain.
            </p>
          </>
        )}
      </div>
    </main>
  );
}
