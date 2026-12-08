import {
  LayoutDashboard,
  UploadCloud,
  FileText,
  Sparkles,
  ShieldCheck,
  Tags,
  BarChart3,
  FileSpreadsheet,
  Settings,
  Search,
  Bell,
  LogOut,
  Menu,
  X,
  ChevronRight,
  Plane,
  User as UserIcon,
  UserRound,
  Store,
} from 'lucide-react'
import { useState, useEffect } from 'react'
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom'
import ThemeToggle from '../components/ThemeToggle'
import { WorkspaceModeContext } from '../contexts/WorkspaceModeContext'
import { useAuth } from '../hooks/useAuth'
import { analyticsAPI } from '../services/api'

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/upload', label: 'Upload Invoices', icon: UploadCloud },
  { to: '/invoices', label: 'All Invoices', icon: FileText },
  { to: '/extraction', label: 'AI Extraction', icon: Sparkles },
  { to: '/validation', label: 'Validation', icon: ShieldCheck },
  { to: '/categories', label: 'Expense Categories', icon: Tags, mode: 'personal' },
  { to: '/analytics', label: 'Analytics', icon: BarChart3, mode: 'personal' },
  { to: '/reports', label: 'Reports', icon: FileSpreadsheet, mode: 'retailer' },
  { to: '/settings', label: 'Settings', icon: Settings },
]

export default function AppLayout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const modeStorageKey = `invoicepilot-workspace-mode:${user?.email || user?.id || 'default'}`
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [notifOpen, setNotifOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [alerts, setAlerts] = useState([])
  const [workspaceMode, setWorkspaceMode] = useState(() =>
    localStorage.getItem(modeStorageKey) === 'retailer' ? 'retailer' : 'personal'
  )

  const visibleNavItems = NAV_ITEMS.filter(
    (item) => !item.mode || item.mode === workspaceMode
  )

  useEffect(() => {
    setSidebarOpen(false)
    setNotifOpen(false)
    setProfileOpen(false)
  }, [location.pathname])

  useEffect(() => {
    localStorage.setItem(modeStorageKey, workspaceMode)
  }, [modeStorageKey, workspaceMode])

  useEffect(() => {
    const analyticsUnavailable = workspaceMode === 'retailer' && location.pathname === '/analytics'
    const reportsUnavailable = workspaceMode === 'personal' && location.pathname === '/reports'
    const categoriesUnavailable =
      workspaceMode === 'retailer' && location.pathname === '/categories'
    if (analyticsUnavailable || reportsUnavailable || categoriesUnavailable) {
      navigate('/', { replace: true })
    }
  }, [workspaceMode, location.pathname, navigate])

  useEffect(() => {
    let active = true
    analyticsAPI
      .dashboard()
      .then((res) => {
        if (!active) return
        const d = res.data
        const items = []
        if (d.pending_review_count > 0) {
          items.push({
            id: 'review',
            title: `${d.pending_review_count} invoice(s) awaiting review`,
            desc: 'Confirm extracted fields and financial validation.',
            to: '/validation',
          })
        }
        if (d.pending_payment_count > 0) {
          items.push({
            id: 'payment',
            title: `${d.pending_payment_count} pending payment approval(s)`,
            desc: 'Human review required before marking paid.',
            to: '/invoices',
          })
        }
        if (d.validation_error_count > 0) {
          items.push({
            id: 'errors',
            title: `${d.validation_error_count} invoice(s) with validation errors`,
            desc: 'Inspect subtotal, tax, or duplicate alerts.',
            to: '/validation',
          })
        }
        setAlerts(items)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [location.pathname])

  const handleSearch = (e) => {
    e.preventDefault()
    const q = searchQuery.trim()
    navigate(q ? `/invoices?search=${encodeURIComponent(q)}` : '/invoices')
  }

  const handleLogout = async () => {
    await logout()
    navigate('/login')
  }

  return (
    <WorkspaceModeContext.Provider value={{ workspaceMode, setWorkspaceMode }}>
      <div className="app-frame min-h-screen text-slate-100">
      {/* Workspace header */}
      <header className="app-header sticky top-0 z-40 border-b text-white">
        <div className="app-topbar-inner flex items-center gap-3 px-4 lg:px-6">
          <button
            type="button"
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="rounded-lg p-2 text-slate-300 hover:bg-slate-800 hover:text-white lg:hidden"
            aria-label="Toggle navigation"
            aria-expanded={sidebarOpen}
          >
            {sidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>

          {/* Brand */}
          <NavLink to="/" className="flex shrink-0 items-center gap-2.5">
            <div className="app-brand-mark flex h-9 w-9 items-center justify-center rounded-xl text-white">
              <Plane className="h-4.5 w-4.5 -rotate-12 stroke-[2.4]" />
            </div>
            <div className="leading-tight">
              <span className="text-base font-bold tracking-tight text-white">
                Invoice<span className="bg-linear-to-r from-violet-300 to-cyan-300 bg-clip-text text-transparent">Pilot</span>
              </span>
              <span className="hidden text-[10px] font-medium tracking-[0.18em] text-slate-400 uppercase sm:block">
                AI Financial Ops
              </span>
            </div>
          </NavLink>

          {/* Search bar */}
          <form onSubmit={handleSearch} className="app-search-form mx-2 flex max-w-xl flex-1 items-center">
            <div className="app-search flex w-full overflow-hidden rounded-xl">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search invoices by vendor, invoice #, or category..."
                className="w-full bg-transparent px-3.5 py-2 text-sm placeholder-slate-400 focus:outline-none"
              />
              <button
                type="submit"
                className="flex items-center justify-center px-3.5"
                aria-label="Search invoices"
              >
                <Search className="h-4 w-4 stroke-[2.4]" />
              </button>
            </div>
          </form>

          {/* Right actions */}
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/upload')}
              className="hidden items-center gap-1.5 rounded-xl border border-violet-400/20 bg-violet-400/10 px-3.5 py-2 text-xs font-semibold text-violet-200 transition hover:bg-violet-400/15 sm:inline-flex"
            >
              <UploadCloud className="h-3.5 w-3.5" />
              Quick Upload
            </button>

            <ThemeToggle />

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen(!notifOpen)
                  setProfileOpen(false)
                }}
                className="relative rounded-xl p-2.5 text-slate-300 transition hover:bg-slate-800 hover:text-white"
                aria-label="Notifications"
              >
                <Bell className="h-5 w-5" />
                {alerts.length > 0 && (
                  <span className="absolute top-1.5 right-1.5 flex h-2 w-2 rounded-full bg-amber-400" />
                )}
              </button>

              {notifOpen && (
                <div className="app-popover absolute right-0 mt-3 w-80 max-w-[calc(100vw-1.5rem)] rounded-2xl p-3">
                  <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-xs font-bold tracking-wide text-slate-200 uppercase">
                      Action Notifications
                    </span>
                    <span className="rounded-full border border-violet-300/20 bg-violet-400/10 px-2 py-0.5 text-[11px] font-semibold text-violet-200">
                      {alerts.length}
                    </span>
                  </div>
                  {alerts.length === 0 ? (
                    <p className="py-4 text-center text-xs text-slate-400">
                      All invoices are reviewed and up to date.
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {alerts.map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => {
                            setNotifOpen(false)
                            navigate(a.to)
                          }}
                          className="flex w-full items-start justify-between gap-2 rounded-xl p-2.5 text-left transition hover:bg-slate-50"
                        >
                          <div>
                            <p className="text-xs font-semibold text-slate-100">{a.title}</p>
                            <p className="text-[11px] text-slate-500">{a.desc}</p>
                          </div>
                          <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Profile dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(!profileOpen)
                  setNotifOpen(false)
                }}
                className="flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-left transition hover:bg-slate-800"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-full border border-violet-300/25 bg-linear-to-br from-violet-500/30 to-cyan-500/20 text-xs font-bold text-violet-100">
                  {(user?.full_name || user?.email || 'U').charAt(0).toUpperCase()}
                </div>
                <div className="hidden text-left md:block">
                  <p className="max-w-[120px] truncate text-xs font-semibold text-white">
                    {user?.full_name || 'Account'}
                  </p>
                  <p className="max-w-[120px] truncate text-[10px] text-slate-400">
                    {user?.email}
                  </p>
                </div>
              </button>

              {profileOpen && (
                <div className="app-popover absolute right-0 mt-3 w-60 rounded-2xl p-1.5">
                  <div className="border-b border-slate-100 px-3 py-2">
                    <p className="truncate text-xs font-semibold text-slate-100">
                      {user?.full_name}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">{user?.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false)
                      navigate('/settings')
                    }}
                    className="mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-medium text-slate-200 hover:bg-slate-100"
                  >
                    <UserIcon className="h-4 w-4 text-slate-500" />
                    Profile & AI Settings
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-medium text-rose-300 hover:bg-rose-50"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <div className="flex">
        {/* Sidebar */}
        <aside
          className={`app-sidebar fixed inset-y-0 left-0 z-30 w-64 border-r pt-[4.25rem] transition-transform duration-300 lg:static lg:translate-x-0 lg:pt-0 ${
            sidebarOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="flex h-[calc(100vh-4.25rem)] flex-col justify-between overflow-y-auto px-3 py-5 lg:h-[calc(100vh-4.25rem)]">
            <div className="space-y-5">
              <section className="workspace-mode-selector" aria-label="Workspace mode">
                <p className="workspace-mode-label">WORKSPACE MODE</p>
                <div
                  className="workspace-mode-options"
                  role="group"
                  aria-label="Choose workspace mode"
                >
                  <button
                    type="button"
                    className={`workspace-mode-option ${workspaceMode === 'personal' ? 'is-active' : ''}`}
                    onClick={() => setWorkspaceMode('personal')}
                    aria-pressed={workspaceMode === 'personal'}
                  >
                    <UserRound className="h-3.5 w-3.5" />
                    Personal
                  </button>
                  <button
                    type="button"
                    className={`workspace-mode-option ${workspaceMode === 'retailer' ? 'is-active' : ''}`}
                    onClick={() => setWorkspaceMode('retailer')}
                    aria-pressed={workspaceMode === 'retailer'}
                  >
                    <Store className="h-3.5 w-3.5" />
                    Retailer
                  </button>
                </div>
              </section>

              <nav className="space-y-1">
                <p className="px-3 pb-2 text-[10px] font-bold tracking-[0.2em] text-slate-500 uppercase">
                  Workspace
                </p>
                {visibleNavItems.map((item) => {
                  const Icon = item.icon
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      className={({ isActive }) =>
                        `app-nav-link flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-medium ${
                          isActive
                            ? 'is-active'
                            : ''
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <Icon
                            className={`h-4.5 w-4.5 shrink-0 ${
                              isActive ? 'text-violet-200' : 'text-slate-500'
                            }`}
                          />
                          <span>{item.label}</span>
                        </>
                      )}
                    </NavLink>
                  )
                })}
              </nav>
            </div>

            <div className="mt-6 rounded-2xl border border-violet-300/15 bg-linear-to-br from-violet-500/10 via-slate-900/30 to-cyan-500/10 p-4">
              <div className="mb-2 flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-violet-300" />
                <p className="text-xs font-semibold text-slate-100">Human-in-the-Loop</p>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                Financial math is validated deterministically with Python Decimal. Payments always require manual review.
              </p>
            </div>
          </div>
        </aside>

        {/* Mobile backdrop */}
        {sidebarOpen && (
          <div
            className="app-overlay fixed inset-0 z-20 bg-slate-950/75 backdrop-blur-sm lg:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        {/* Main content */}
        <main className="app-main min-w-0 flex-1 px-4 py-7 lg:px-8 lg:py-9">
          <div className="mx-auto max-w-[1440px]">
            <Outlet />
          </div>
        </main>
      </div>
      </div>
    </WorkspaceModeContext.Provider>
  )
}
