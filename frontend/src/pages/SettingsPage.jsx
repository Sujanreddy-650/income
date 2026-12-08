import { useEffect, useState } from 'react'
import { User, Cpu, CheckCircle2, AlertCircle, Save } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { authAPI, aiAPI } from '../services/api'
import { getErrorMessage } from '../utils/formatters'

export default function SettingsPage() {
  const { user, refreshUser } = useAuth()
  const [fullName, setFullName] = useState(user?.full_name || '')
  const [companyName, setCompanyName] = useState(user?.company_name || '')
  const [aiStatus, setAiStatus] = useState(null)
  const [selectedProvider, setSelectedProvider] = useState('gemini')
  const [savingProfile, setSavingProfile] = useState(false)
  const [savingAi, setSavingAi] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    setFullName(user?.full_name || '')
    setCompanyName(user?.company_name || '')
  }, [user])

  useEffect(() => {
    aiAPI
      .status()
      .then((res) => {
        setAiStatus(res.data)
        setSelectedProvider(res.data.active_provider || 'gemini')
      })
      .catch(() => {})
  }, [])

  const handleSaveProfile = async (e) => {
    e.preventDefault()
    setSavingProfile(true)
    setError('')
    setMessage('')
    try {
      await authAPI.updateProfile({
        full_name: fullName.trim(),
        company_name: companyName.trim() || null,
      })
      await refreshUser()
      setMessage('Profile updated successfully.')
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to update profile'))
    } finally {
      setSavingProfile(false)
    }
  }

  const handleSwitchProvider = async () => {
    setSavingAi(true)
    setError('')
    setMessage('')
    try {
      const res = await aiAPI.updateProvider(selectedProvider)
      setAiStatus(res.data)
      setMessage(`Active AI provider switched to ${res.data.active_provider.toUpperCase()}.`)
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to switch AI provider'))
    } finally {
      setSavingAi(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Profile & AI Settings
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage your user profile and configure active Gemini / Groq provider routing. API keys stay strictly on the backend.
        </p>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {message && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Profile Form */}
        <form
          onSubmit={handleSaveProfile}
          className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs"
        >
          <div className="mb-4 flex items-center gap-2">
            <User className="h-5 w-5 text-slate-700" />
            <h2 className="text-base font-bold text-slate-900">User Profile</h2>
          </div>

          <div className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Email Address
              </label>
              <input
                type="email"
                disabled
                value={user?.email || ''}
                className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-500"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Full Name
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Company / Workspace Name
              </label>
              <input
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              <Save className="h-4 w-4 text-amber-400" />
              {savingProfile ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>

        {/* AI Provider Controls */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-4 flex items-center gap-2">
            <Cpu className="h-5 w-5 text-slate-700" />
            <h2 className="text-base font-bold text-slate-900">AI Provider Configuration</h2>
          </div>

          {aiStatus ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                  <p className="text-xs font-bold text-slate-700">Google Gemini</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Model: {aiStatus.gemini_model}
                  </p>
                  <span
                    className={`mt-2 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      aiStatus.gemini_configured
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {aiStatus.gemini_configured ? 'API Key Configured' : 'Missing Key in .env'}
                  </span>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                  <p className="text-xs font-bold text-slate-700">Groq</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Model: {aiStatus.groq_model}
                  </p>
                  <span
                    className={`mt-2 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      aiStatus.groq_configured
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {aiStatus.groq_configured ? 'API Key Configured' : 'Missing Key in .env'}
                  </span>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Default Active AI Provider
                </label>
                <div className="flex gap-2">
                  <select
                    value={selectedProvider}
                    onChange={(e) => setSelectedProvider(e.target.value)}
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="gemini">Google Gemini</option>
                    <option value="groq">Groq</option>
                  </select>
                  <button
                    type="button"
                    disabled={savingAi}
                    onClick={handleSwitchProvider}
                    className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                  >
                    {savingAi ? 'Switching...' : 'Apply'}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-500">Loading AI provider status...</p>
          )}
        </div>
      </div>
    </div>
  )
}
