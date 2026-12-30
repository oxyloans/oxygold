import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, LockKeyhole, Mail, Megaphone, ShieldCheck } from 'lucide-react';
import * as adminService from '../services/adminService';
import { analytics } from '../../analytics';
import adminGoldBg from '../../assets/admin_gold_bg.webp';
import oxygoldLogoWk from '../../assets/oxygoldlogo-wk.webp';
import oxygoldLogoBk from '../../assets/oxygoldlogo-bk.webp';
import { Button } from '../campaign-admin/ui/button';
import { Card } from '../campaign-admin/ui/card';
import { Input } from '../campaign-admin/ui/input';

type LoginRole = 'ADMIN' | 'CAMPAIGN';

const AdminLogin = () => {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginRole, setLoginRole] = useState<LoginRole>('ADMIN');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');

    if (!email.trim() || !password) {
      analytics.trackFormValidationError('admin_login', 'credentials', 'missing_email_or_password');
      setError('Please enter both email and password.');
      return;
    }

    setLoading(true);
    try {
      const data = await adminService.adminLogin(email.trim(), password, loginRole);
      const accessToken =
        data?.data?.accessToken ||
        data?.accessToken ||
        data?.result?.accessToken ||
        data?.data?.token ||
        data?.result?.token ||
        data?.token ||
        '';
      const refreshToken =
        data?.data?.refreshToken ||
        data?.refreshToken ||
        data?.result?.refreshToken ||
        '';

      if (!accessToken) {
        throw new Error('Authentication succeeded without an access token. Please try again.');
      }

      const resolvedRole = String(data?.data?.role || data?.role || loginRole).toUpperCase();

      localStorage.setItem(
        'admin',
        JSON.stringify({
          ...data,
          email: data?.data?.email || email.trim(),
          isLoggedIn: true,
          token: accessToken,
          accessToken,
          ...(refreshToken ? { refreshToken } : {}),
          role: resolvedRole,
        }),
      );
      analytics.trackLoginSuccess('password', 'admin', data?.data?.userId ?? data?.data?.id ?? null);
      navigate(loginRole === 'ADMIN' ? '/admin/dashboard' : '/campaign-admin/dashboard', {
        replace: true,
      });
    } catch (err) {
      analytics.trackLoginFailure('password', err instanceof Error ? err.message : 'login_failed', 'admin');
      setError(err instanceof Error ? err.message : 'Login failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f5f3ee] p-4 sm:p-6">
      <Card className="grid w-full max-w-3xl overflow-hidden rounded-2xl border-stone-200/80 bg-white shadow-xl shadow-stone-900/10 md:grid-cols-2">
        {/* Left Hero Panel (50% width) */}
        <section
          className="relative hidden flex-col justify-between overflow-hidden bg-[#211809] p-7 text-white md:flex"
          style={{
            backgroundImage: `linear-gradient(180deg, rgba(20, 15, 7, 0.42), rgba(20, 15, 7, 0.9)), url('${adminGoldBg}')`,
            backgroundPosition: 'center',
            backgroundSize: 'cover',
          }}
        >
          <div className="relative z-10 inline-flex w-fit items-center">
            <img
              src={oxygoldLogoWk}
              alt="OxyGold AI"
              className="h-11 w-auto max-w-[190px] object-contain"
            />
          </div>

          <div className="relative z-10 my-6">
            <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.22em] text-amber-300">
              Secure workspace
            </p>
            <h1 className="text-2xl font-semibold leading-snug tracking-tight">
              Manage your gold business with confidence.
            </h1>
            <p className="mt-3 text-xs leading-5 text-white/75">
              Sign in to your OxyGold administration workspace and continue where your team left off.
            </p>
          </div>

          <p className="relative z-10 text-[11px] text-white/60">
            Trusted access for authorized team members.
          </p>
        </section>

        {/* Right Form Panel (50% width) */}
        <section className="flex items-center justify-center p-6 sm:p-8">
          <div className="w-full max-w-sm">
            <div className="mb-4 flex items-center justify-between md:hidden">
              <div className="inline-flex items-center">
                <img
                  src={oxygoldLogoBk}
                  alt="OxyGold AI"
                  className="h-10 w-auto max-w-[170px] object-contain"
                />
              </div>
              <span className="text-[11px] font-bold uppercase tracking-widest text-amber-700">
                Admin Portal
              </span>
            </div>

            <div className="mb-4">
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-amber-700">
                Welcome back
              </p>
              <h2 className="mt-1 text-xl font-bold tracking-tight text-stone-900 sm:text-2xl">
                Sign in to OxyGold
              </h2>
              <p className="mt-1 text-xs text-stone-500">
                Choose your workspace, then enter your credentials.
              </p>
            </div>

            <div className="mb-4 grid grid-cols-2 gap-2.5" aria-label="Choose sign-in role">
              <Button
                variant="outline"
                aria-pressed={loginRole === 'ADMIN'}
                onClick={() => {
                  setLoginRole('ADMIN');
                  setError('');
                }}
                className={`h-auto justify-start gap-2.5 rounded-xl p-2.5 text-left ${
                  loginRole === 'ADMIN'
                    ? 'border-amber-700 bg-amber-50 text-amber-950 hover:bg-amber-50 hover:border-amber-700'
                    : 'border-stone-200 bg-white text-stone-600 hover:border-stone-300 hover:bg-stone-50'
                }`}
              >
                <ShieldCheck className="size-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block text-xs font-bold">Admin</span>
                  <span className="block truncate text-[11px] font-normal opacity-70">Main workspace</span>
                </span>
              </Button>
              <Button
                variant="outline"
                aria-pressed={loginRole === 'CAMPAIGN'}
                onClick={() => {
                  setLoginRole('CAMPAIGN');
                  setError('');
                }}
                className={`h-auto justify-start gap-2.5 rounded-xl p-2.5 text-left ${
                  loginRole === 'CAMPAIGN'
                    ? 'border-amber-700 bg-amber-50 text-amber-950 hover:bg-amber-50 hover:border-amber-700'
                    : 'border-stone-200 bg-white text-stone-600 hover:border-stone-300 hover:bg-stone-50'
                }`}
              >
                <Megaphone className="size-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block text-xs font-bold">Campaign Admin</span>
                  <span className="block truncate text-[11px] font-normal opacity-70">Campaign workspace</span>
                </span>
              </Button>
            </div>

            <form onSubmit={handleLogin} className="space-y-3.5">
              <div>
                <label htmlFor="admin-email" className="mb-1.5 block text-xs font-semibold text-stone-700">
                  Email address
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-stone-400" aria-hidden="true" />
                  <Input
                    id="admin-email"
                    type="email"
                    autoComplete="username"
                    placeholder="you@company.com"
                    value={email}
                    onChange={(event) => {
                      setEmail(event.target.value);
                      setError('');
                    }}
                    className="h-10 rounded-xl border-stone-200 bg-stone-50 pl-10 text-stone-900 placeholder:text-stone-400 focus-visible:border-amber-700 focus-visible:bg-white focus-visible:ring-amber-700/10"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="admin-password" className="mb-1.5 block text-xs font-semibold text-stone-700">
                  Password
                </label>
                <div className="relative">
                  <LockKeyhole className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-stone-400" aria-hidden="true" />
                  <Input
                    id="admin-password"
                    type="password"
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      setError('');
                    }}
                    className="h-10 rounded-xl border-stone-200 bg-stone-50 pl-10 text-stone-900 placeholder:text-stone-400 focus-visible:border-amber-700 focus-visible:bg-white focus-visible:ring-amber-700/10"
                  />
                </div>
              </div>

              {error && (
                <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                  {error}
                </p>
              )}

              <Button
                type="submit"
                disabled={loading}
                className="h-10 w-full rounded-xl bg-[#8b6914] font-bold text-white shadow-md shadow-amber-900/15 hover:bg-[#73570f] focus-visible:ring-amber-700"
              >
                {loading ? 'Verifying credentials…' : `Sign in to ${loginRole === 'ADMIN' ? 'Admin' : 'Campaign Admin'}`}
                {!loading && <ArrowRight className="size-4" aria-hidden="true" />}
              </Button>
            </form>

            <p className="mt-4 border-t border-stone-100 pt-3.5 text-center text-[11px] leading-4 text-stone-500">
              Authorized access only. Your sign-in is protected by secure authentication.
            </p>
          </div>
        </section>
      </Card>
    </main>
  );
};

export default AdminLogin;
