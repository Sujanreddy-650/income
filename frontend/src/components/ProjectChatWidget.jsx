import { useEffect, useRef, useState } from 'react'
import { Bot, MessageCircle, Send, Trash2, X, LoaderCircle, FileText } from 'lucide-react'
import { chatAPI } from '../services/api'

const FALLBACK = "I couldn't find that in the InvoicePilot project documentation."

function initialMessages(storageKey) {
  try {
    const stored = JSON.parse(sessionStorage.getItem(storageKey) || '[]')
    if (Array.isArray(stored) && stored.length) return stored
  } catch {
    // Start with a clean active session when stored data is malformed.
  }
  return [{ id: 'welcome', role: 'assistant', content: 'Hi! Ask me about InvoicePilot features, setup, or how the project works.' }]
}

export default function ProjectChatWidget({ userId }) {
  const storageKey = `invoicepilot-project-chat:${userId || 'user'}`
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState(() => initialMessages(storageKey))
  const [draft, setDraft] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const listRef = useRef(null)
  const inputRef = useRef(null)

  useEffect(() => {
    setMessages(initialMessages(storageKey))
  }, [storageKey])

  useEffect(() => {
    sessionStorage.setItem(storageKey, JSON.stringify(messages.slice(-40)))
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight
  }, [messages, storageKey, loading])

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  const clearChat = () => {
    const welcome = [{ id: 'welcome', role: 'assistant', content: 'Hi! Ask me about InvoicePilot features, setup, or how the project works.' }]
    setMessages(welcome)
    setError('')
    sessionStorage.removeItem(storageKey)
  }

  const sendMessage = async (event) => {
    event?.preventDefault()
    const question = draft.trim()
    if (!question || loading) return
    const userMessage = { id: crypto.randomUUID(), role: 'user', content: question }
    const previous = messages.filter((item) => item.id !== 'welcome').slice(-8)
    setMessages((items) => [...items, userMessage])
    setDraft('')
    setError('')
    setLoading(true)
    try {
      const { data } = await chatAPI.ask(question, previous.map(({ role, content }) => ({ role, content })))
      setMessages((items) => [...items, {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: data.answer || FALLBACK,
        citations: Array.isArray(data.citations) ? data.citations : [],
      }])
    } catch (requestError) {
      const detail = requestError.response?.data?.detail
      setError(typeof detail === 'string' ? detail : 'I couldn’t reach project chat. Check your connection and try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      {open && (
        <section className="fixed right-4 bottom-24 z-50 flex h-[min(620px,calc(100dvh-8rem))] w-[min(400px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-950 shadow-2xl shadow-black/50" aria-label="InvoicePilot project chat">
          <header className="flex items-center justify-between border-b border-slate-800 bg-slate-900/90 px-4 py-3">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300"><Bot className="h-5 w-5" /></span>
              <div><h2 className="text-sm font-semibold text-white">Project assistant</h2><p className="text-[11px] text-slate-400">Answers from InvoicePilot docs</p></div>
            </div>
            <div className="flex items-center gap-1">
              <button type="button" onClick={clearChat} title="Clear chat" aria-label="Clear chat" className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white"><Trash2 className="h-4 w-4" /></button>
              <button type="button" onClick={() => setOpen(false)} title="Close chat" aria-label="Close chat" className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white"><X className="h-4 w-4" /></button>
            </div>
          </header>

          <div ref={listRef} className="flex-1 space-y-4 overflow-y-auto p-4" aria-live="polite">
            {messages.map((message) => (
              <div key={message.id} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[88%] rounded-2xl px-3.5 py-3 ${message.role === 'user' ? 'rounded-br-md bg-violet-600 text-white' : 'rounded-bl-md border border-slate-800 bg-slate-900 text-slate-200'}`}>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed">{message.content}</p>
                  {!!message.citations?.length && (
                    <div className="mt-3 border-t border-slate-700/70 pt-2">
                      <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Sources</p>
                      {message.citations.map((source) => <div key={source} className="flex items-start gap-1.5 py-0.5 text-[11px] text-cyan-300"><FileText className="mt-0.5 h-3 w-3 shrink-0" /><span className="break-all">{source}</span></div>)}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {loading && <div className="flex items-center gap-2 text-xs text-slate-400"><LoaderCircle className="h-4 w-4 animate-spin text-violet-300" />Searching project documentation…</div>}
            {error && <div role="alert" className="rounded-xl border border-rose-500/20 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">{error}</div>}
          </div>

          <form onSubmit={sendMessage} className="border-t border-slate-800 p-3">
            <div className="flex items-end gap-2 rounded-xl border border-slate-700 bg-slate-900 p-2 focus-within:border-violet-400/70">
              <textarea ref={inputRef} value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); sendMessage() } }} maxLength={2000} rows={1} placeholder="Ask about the project…" aria-label="Message project assistant" className="max-h-28 min-h-9 flex-1 resize-y bg-transparent px-1 py-2 text-sm text-white outline-none placeholder:text-slate-500" />
              <button type="submit" disabled={loading || !draft.trim()} aria-label="Send message" className="mb-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-600 text-white transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-40"><Send className="h-4 w-4" /></button>
            </div>
            <p className="mt-1.5 px-1 text-[10px] text-slate-500">Shift + Enter for a new line</p>
          </form>
        </section>
      )}
      <button type="button" onClick={() => setOpen((value) => !value)} aria-label={open ? 'Close project chat' : 'Open project chat'} aria-expanded={open} className="fixed right-4 bottom-4 z-50 flex h-14 w-14 items-center justify-center rounded-full border border-violet-300/30 bg-violet-600 text-white shadow-xl shadow-violet-950/40 transition hover:scale-105 hover:bg-violet-500 focus-visible:outline-offset-4">
        {open ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
      </button>
    </>
  )
}
