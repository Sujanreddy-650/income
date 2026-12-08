import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Plane,
  User,
  Mail,
  Lock,
  Building2,
  AlertCircle,
  ArrowRight,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { getErrorMessage } from '../utils/formatters'
import ThemeToggle from '../components/ThemeToggle'

export default function RegisterPage() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    company_name: '',
    password: '',
  })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (form.password.length < 8) {
      setError('Password must be at least 8 characters long.')
      return
    }
    setLoading(true)
    try {
      await register({
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        company_name: form.company_name.trim() || null,
        password: form.password,
      })
      navigate('/')
    } catch (err) {
      setError(getErrorMessage(err, 'Registration failed'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-shell">
      <section className="auth-showcase">
        <div className="relative z-10 flex items-center gap-3">
          <div className="auth-brand-mark flex h-11 w-11 items-center justify-center rounded-2xl">
            <Plane className="h-5 w-5 -rotate-12 stroke-[2.4]" />
          </div>
          <div className="leading-tight">
            <p className="text-lg font-bold tracking-tight text-white">
              Invoice<span className="text-violet-300">Pilot</span>
            </p>
            <p className="text-[10px] font-medium tracking-[0.2em] text-slate-400 uppercase">
              AI financial operations
            </p>
          </div>
        </div>

        <div className="auth-orb" aria-hidden="true" />
        <div className="auth-showcase-copy">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-cyan-300/20 bg-cyan-400/10 px-3 py-1.5 text-xs font-medium text-cyan-200">
            <Sparkles className="h-3.5 w-3.5" />
            Every detail, in perspective
          </div>
          <h2>
            Make the busywork
            <br />
            <span>make sense.</span>
          </h2>
          <p className="mt-6 max-w-lg text-base leading-7 text-slate-400">
            Start a more thoughtful way to manage invoices: AI helps extract the details, while your team stays in control.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            {['Capture documents', 'Review with confidence', 'Understand spending'].map((feature) => (
              <span
                key={feature}
                className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.035] px-3 py-2 text-xs text-slate-300"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-cyan-300 shadow-[0_0_10px_rgba(34,211,238,.65)]" />
                {feature}
              </span>
            ))}
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-2 text-xs text-slate-500">
          <ShieldCheck className="h-4 w-4 text-emerald-300" />
          Your financial workspace, protected
        </div>
      </section>

      <main className="auth-panel">
        <ThemeToggle className="auth-theme-toggle" />
        <div className="auth-card">
          <div className="auth-compact-brand">
            <span className="auth-brand-mark flex h-10 w-10 items-center justify-center rounded-xl">
              <Plane className="h-4.5 w-4.5 -rotate-12 stroke-[2.4]" />
            </span>
            <span className="text-sm font-bold tracking-tight text-white">
              Invoice<span className="text-violet-300">Pilot</span>
            </span>
          </div>
          <div className="mb-7">
            <p className="mb-2 text-xs font-semibold tracking-[0.18em] text-violet-300 uppercase">
              Get started
            </p>
            <h1 className="text-3xl font-semibold tracking-tight text-white">
              Create your workspace
            </h1>
            <p className="mt-2 text-sm leading-6 text-slate-400">
              Set up your account to bring invoices into focus.
            </p>
          </div>

          {error && (
            <div className="mb-5 flex items-center gap-2 rounded-xl border border-rose-400/20 bg-rose-500/10 px-3.5 py-3 text-xs font-medium text-rose-200">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-2 block text-xs font-semibold text-slate-300">
                Full Name
              </label>
              <div className="relative">
                <User className="absolute top-3 left-3.5 h-4 w-4 text-slate-500" />
                <input
                  type="text"
                  required
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  placeholder="Alex Mercer"
                  className="w-full rounded-xl py-2.5 pr-4 pl-10 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="mb-2 block text-xs font-semibold text-slate-300">
                Work Email
              </label>
              <div className="relative">
                <Mail className="absolute top-3 left-3.5 h-4 w-4 text-slate-500" />
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="alex@company.com"
                  className="w-full rounded-xl py-2.5 pr-4 pl-10 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="mb-2 block text-xs font-semibold text-slate-300">
                Organization / Team (Optional)
              </label>
              <div className="relative">
                <Building2 className="absolute top-3 left-3.5 h-4 w-4 text-slate-500" />
                <input
                  type="text"
                  value={form.company_name}
                  onChange={(e) => setForm({ ...form, company_name: e.target.value })}
                  placeholder="Acme Operations"
                  className="w-full rounded-xl py-2.5 pr-4 pl-10 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="mb-2 block text-xs font-semibold text-slate-300">
                Password (min. 8 characters)
              </label>
              <div className="relative">
                <Lock className="absolute top-3 left-3.5 h-4 w-4 text-slate-500" />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="Create a strong password"
                  className="w-full rounded-xl py-2.5 pr-4 pl-10 text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-white disabled:opacity-60"
            >
              {loading ? 'Creating account...' : 'Create Account'}
              {!loading && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>

          <p className="auth-footer mt-6 border-t pt-5 text-center text-xs text-slate-400">
            Already have an account?{' '}
            <Link to="/login" className="font-semibold underline decoration-violet-400/60 underline-offset-4">
              Sign in
            </Link>
          </p>
        </div>
      </main>
    </div>
  )
}
