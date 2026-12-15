import { forwardRef, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowRight, BarChart3, Clock, Eye, EyeOff, Globe2, Loader2, Lock, Mail, ShieldCheck, User } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext.jsx';
import api, { errMsg } from '../services/api.js';

const loginSchema = z.object({ email: z.string().trim().email('Enter a valid email address'), password: z.string().min(1, 'Enter your password') });
const registerSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name'),
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(8, 'Use at least 8 characters'),
});

const POINTS = [[Globe2, 'Time-zone scheduling'], [ShieldCheck, 'Consent built in'], [BarChart3, 'Live tracking']];
const ZONES = [['New York', 'EST'], ['London', 'GMT'], ['Mumbai', 'IST'], ['Sydney', 'AEDT']];
const BARS = [[42, 18], [58, 26], [50, 22], [74, 34], [66, 30], [88, 44], [80, 38]];

function Logo({ dark }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="h-10 w-10 rounded-xl bg-primary grid place-items-center shadow-lg shadow-primary/30"><Mail size={20} className="text-white" /></div>
      <span className={`text-[22px] font-semibold tracking-tight ${dark ? 'text-white' : 'text-ink'}`}>MailConnect</span>
    </div>
  );
}

const IconInput = forwardRef(function IconInput({ icon: Icon, error, right, ...props }, ref) {
  return (
    <div>
      <div className="relative">
        <Icon size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
        <input ref={ref} {...props} className={`w-full h-12 rounded-xl border bg-white pl-11 ${right ? 'pr-12' : 'pr-4'} text-[14.5px] text-ink placeholder:text-slate-400 transition focus:outline-none focus:ring-4 ${error ? 'border-red-300 focus:border-red-400 focus:ring-red-100' : 'border-slate-200 hover:border-slate-300 focus:border-primary focus:ring-primary/15'}`} aria-invalid={!!error} />
        {right}
      </div>
      {error && <p className="text-xs text-red-600 mt-1.5">{error}</p>}
    </div>
  );
});

const FLOATERS = [[8, 0, 20], [24, 3.5, 16], [42, 1.5, 24], [60, 5, 18], [78, 2.5, 22], [90, 6.5, 15]];

function BrandPanel() {
  return (
    <aside className="lg-panel-in relative hidden lg:flex flex-col overflow-hidden bg-[#07102a] text-white px-12 xl:px-16 2xl:px-24 py-10 min-h-[740px]">
      <div className="lg-orb absolute -top-40 -right-32 h-[34rem] w-[34rem] rounded-full bg-blue-600/30 blur-[110px]" />
      <div className="lg-orb absolute -bottom-48 -left-32 h-[30rem] w-[30rem] rounded-full bg-teal-400/20 blur-[110px]" style={{ animationDelay: '-6s' }} />
      <div className="lg-orb absolute top-1/3 left-1/3 h-72 w-72 rounded-full bg-indigo-500/20 blur-[100px]" style={{ animationDelay: '-11s' }} />
      <div className="absolute inset-0 opacity-[.06]" style={{ backgroundImage: 'radial-gradient(#fff 1px, transparent 1px)', backgroundSize: '24px 24px' }} />
      {FLOATERS.map(([x, d, sz], i) => (
        <Mail key={i} size={sz} className="lg-rise absolute bottom-0 text-teal-200/60" style={{ left: `${x}%`, animationDelay: `${d}s`, animationDuration: `${12 + (i % 3) * 3}s` }} />
      ))}

      <div className="lg-rev relative" style={{ animationDelay: '.35s' }}><Logo dark /></div>

      <div className="relative flex-1 flex items-center py-10">
        <div className="w-full max-w-[34rem] 2xl:max-w-[42rem] mx-auto">
          <span className="lg-rev inline-flex items-center gap-2 rounded-full bg-white/10 ring-1 ring-white/15 px-3 py-1 text-[12px] text-slate-200"><span className="relative flex h-2 w-2"><span className="lg-ping absolute inline-flex h-full w-full rounded-full bg-teal-300" /><span className="relative h-2 w-2 rounded-full bg-teal-300" /></span>Email marketing &amp; automation</span>
          <h2 className="lg-rev mt-5 text-[40px] xl:text-[44px] 2xl:text-[54px] leading-[1.08] font-semibold tracking-tight" style={{ animationDelay: '.5s' }}>Reach every inbox at <span className="lg-shimmer">the right time.</span></h2>
          <p className="lg-rev mt-4 text-[15.5px] 2xl:text-[17px] leading-relaxed text-slate-300" style={{ animationDelay: '.62s' }}>Plan, schedule and track campaigns across every time zone, from one clean workspace.</p>

          <div className="mt-9 grid grid-cols-5 gap-3.5">
            <div className="lg-rev col-span-3 rounded-2xl bg-white/[.07] ring-1 ring-white/10 p-4" style={{ animationDelay: '.76s' }}>
              <div className="flex items-center justify-between"><span className="text-[12.5px] font-medium text-slate-100">Scheduled for 9:00 AM local</span><span className="rounded-full bg-teal-400/15 text-teal-300 text-[10.5px] px-2 py-0.5">Live</span></div>
              <ul className="mt-3 space-y-1.5">
                {ZONES.map(([city, tz], i) => (
                  <li key={city} className="lg-row flex items-center justify-between rounded-lg px-3 py-2 text-[13px]" style={{ animationDelay: `${i * 1.25}s` }}>
                    <span className="flex items-center gap-2.5"><span className="h-2 w-2 rounded-full bg-teal-300" />{city}</span><span className="text-slate-400 text-[12px]">{tz}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="lg-rev col-span-2 rounded-2xl bg-white/[.07] ring-1 ring-white/10 p-4 flex flex-col" style={{ animationDelay: '.9s' }}>
              <span className="text-[12.5px] font-medium text-slate-100">Engagement</span>
              <div className="mt-3 flex-1 flex items-end gap-1.5 min-h-[120px] 2xl:min-h-[150px]">
                {BARS.map(([a, b], i) => (
                  <div key={i} className="lg-bar flex-1 flex flex-col justify-end gap-[3px] h-full" style={{ animationDelay: `${i * 0.18}s` }}>
                    <div className="rounded-sm bg-blue-400/80" style={{ height: `${a}%` }} />
                    <div className="rounded-sm bg-teal-300/90" style={{ height: `${b}%` }} />
                  </div>
                ))}
              </div>
              <div className="mt-3 flex gap-3 text-[11px] text-slate-400"><span className="flex items-center gap-1"><i className="h-2 w-2 rounded-sm bg-blue-400" />Opened</span><span className="flex items-center gap-1"><i className="h-2 w-2 rounded-sm bg-teal-300" />Clicked</span></div>
            </div>
          </div>

          <ul className="lg-rev mt-8 flex flex-wrap gap-x-7 gap-y-3" style={{ animationDelay: '1.05s' }}>
            {POINTS.map(([Icon, text]) => <li key={text} className="flex items-center gap-2 text-[13.5px] text-slate-200"><Icon size={16} className="text-teal-300" />{text}</li>)}
          </ul>
        </div>
      </div>

      <p className="relative text-[12px] text-slate-500">© {new Date().getFullYear()} MailConnect</p>
    </aside>
  );
}

export default function Login({ register: isRegister }) {
  const { login, register } = useAuth();
  const nav = useNavigate();
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const [pending, setPending] = useState('');
  const [signup, setSignup] = useState(true);
  useEffect(() => { api.get('/auth/config').then((r) => setSignup(r.data.allowRegistration !== false)).catch(() => {}); }, []);
  const { register: reg, handleSubmit, formState: { errors } } = useForm({ resolver: zodResolver(isRegister ? registerSchema : loginSchema) });

  const onSubmit = async (v) => {
    setBusy(true);
    try {
      if (isRegister) {
        const r = await register(v);
        if (r?.pending) { setPending(r.message || 'Your account is waiting for administrator approval.'); return; }
      } else await login(v);
      nav('/');
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-full grid lg:grid-cols-[6fr_5fr]">
      <BrandPanel />

      <main className="flex flex-col bg-[#f4f7fc] min-h-full">
        <header className="flex items-center justify-between px-6 sm:px-10 py-6">
          <div className="lg:hidden"><Logo /></div>
          <p className="ml-auto hidden sm:block text-[13.5px] text-muted">
            {isRegister ? <>Already have an account? <Link className="ml-1 font-semibold text-primary hover:underline" to="/login">Sign in</Link></> : (signup ? <>New to MailConnect? <Link className="ml-1 font-semibold text-primary hover:underline" to="/register">Create an account</Link></> : null)}
          </p>
        </header>

        <div className="flex-1 grid place-items-center px-6 sm:px-12 xl:px-20 pb-10">
          <div className="lg-card relative overflow-hidden w-full max-w-[440px] 2xl:max-w-[480px] rounded-3xl bg-white border border-white shadow-[0_30px_80px_-20px_rgba(15,23,42,.25)] p-8 sm:p-10">
            <span className="lg-card-sheen pointer-events-none absolute inset-y-0 left-0 w-1/3" />
            {pending ? (
              <div className="text-center py-6">
                <div className="mx-auto h-16 w-16 rounded-full bg-amber-50 grid place-items-center mf-pop"><Clock size={30} className="text-amber-600" /></div>
                <h1 className="text-[26px] font-semibold mt-5">Request received</h1>
                <p className="text-[15px] text-muted mt-2">{pending}</p>
                <p className="text-[13px] text-muted mt-1">You'll be able to sign in once an administrator approves your account.</p>
                <Link to="/login" className="btn-outline mt-6 inline-flex">Back to sign in</Link>
              </div>
            ) : isRegister && !signup ? (
              <div className="text-center py-6">
                <div className="mx-auto h-16 w-16 rounded-full bg-slate-100 grid place-items-center"><Lock size={28} className="text-slate-500" /></div>
                <h1 className="text-[26px] font-semibold mt-5">Sign-up is closed</h1>
                <p className="text-[15px] text-muted mt-2">New accounts are created by an administrator. Ask them to set one up for you.</p>
                <Link to="/login" className="btn-primary mt-6 inline-flex">Go to sign in</Link>
              </div>
            ) : (<>
            <h1 className="text-[32px] leading-tight font-semibold tracking-tight">{isRegister ? 'Create your workspace' : 'Welcome back'}</h1>
            <p className="text-[15px] text-muted mt-2">{isRegister ? 'Start sending smarter campaigns in minutes.' : 'Sign in to manage your campaigns.'}</p>

            <form onSubmit={handleSubmit(onSubmit)} className="lg-stagger mt-8 space-y-5" noValidate>
              {isRegister && (
                <div><label className="label text-[13px]" htmlFor="name">Full name</label>
                  <IconInput id="name" icon={User} placeholder="Your name" autoComplete="name" error={errors.name?.message} {...reg('name')} /></div>
              )}
              <div><label className="label text-[13px]" htmlFor="email">Email address</label>
                <IconInput id="email" icon={Mail} type="email" placeholder="name@mailconnect.com" autoComplete="email" error={errors.email?.message} {...reg('email')} /></div>
              <div><label className="label text-[13px]" htmlFor="password">Password</label>
                <IconInput id="password" icon={Lock} type={show ? 'text' : 'password'} placeholder={isRegister ? 'At least 8 characters' : 'Enter your password'} autoComplete={isRegister ? 'new-password' : 'current-password'} error={errors.password?.message} {...reg('password')}
                  right={<button type="button" onClick={() => setShow((s) => !s)} className="absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8 grid place-items-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100" aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff size={17} /> : <Eye size={17} />}</button>} /></div>

              <button disabled={busy} className="lg-btn group relative overflow-hidden w-full h-12 rounded-xl bg-primary text-white text-[15px] font-semibold shadow-lg shadow-primary/25 hover:bg-primary-700 active:scale-[.99] transition disabled:opacity-60 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2">
                {busy && <Loader2 size={17} className="animate-spin" />}
                {isRegister ? 'Create account' : 'Sign in'}
                {!busy && <ArrowRight size={17} className="transition-transform group-hover:translate-x-0.5" />}
              </button>
            </form>

            </>)}
            <p className="sm:hidden text-center text-[14px] text-muted mt-6">
              {isRegister ? <>Already have an account? <Link className="font-semibold text-primary" to="/login">Sign in</Link></> : (signup ? <>New to MailConnect? <Link className="font-semibold text-primary" to="/register">Create an account</Link></> : null)}
            </p>
            <div className="mt-8 flex items-center justify-center gap-1.5 text-[12.5px] text-slate-400"><ShieldCheck size={14} /> Secure sign-in · Your data is encrypted</div>
          </div>
        </div>
      </main>
    </div>
  );
}
