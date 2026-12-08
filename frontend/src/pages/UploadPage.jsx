import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  UploadCloud,
  FileText,
  Image as ImageIcon,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Trash2,
  ArrowRight,
  Loader2,
} from 'lucide-react'
import { invoicesAPI } from '../services/api'
import StatusBadge from '../components/StatusBadge'
import { formatBytes, formatDate, getErrorMessage } from '../utils/formatters'

const ALLOWED_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
const ALLOWED_EXTS = ['.pdf', '.jpg', '.jpeg', '.png', '.webp']
const MAX_SIZE_BYTES = 15 * 1024 * 1024

export default function UploadPage() {
  const navigate = useNavigate()
  const fileInputRef = useRef(null)
  const [selectedFiles, setSelectedFiles] = useState([])
  const [dragActive, setDragActive] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState('')
  const [uploadedResults, setUploadedResults] = useState([])
  const [extractingIds, setExtractingIds] = useState({})
  const [history, setHistory] = useState([])

  const loadHistory = async () => {
    try {
      const res = await invoicesAPI.uploadHistory()
      setHistory(res.data || [])
    } catch {
      // ignore initial load error
    }
  }

  useEffect(() => {
    loadHistory()
  }, [])

  const validateAndAddFiles = (fileList) => {
    setError('')
    const incoming = Array.from(fileList || [])
    const valid = []
    const rejected = []

    incoming.forEach((file) => {
      const lower = file.name.toLowerCase()
      const validExt = ALLOWED_EXTS.some((ext) => lower.endsWith(ext))
      const validMime = !file.type || ALLOWED_TYPES.includes(file.type)
      if (!validExt || !validMime) {
        rejected.push(`${file.name} (unsupported type; use PDF, JPG, PNG)`)
        return
      }
      if (file.size > MAX_SIZE_BYTES) {
        rejected.push(`${file.name} (exceeds 15 MB limit)`)
        return
      }
      valid.push(file)
    })

    if (rejected.length > 0) {
      setError(`Rejected files: ${rejected.join(', ')}`)
    }
    if (valid.length > 0) {
      setSelectedFiles((prev) => [...prev, ...valid])
    }
  }

  const handleDrop = (e) => {
    e.preventDefault()
    e.stopPropagation()
    setDragActive(false)
    validateAndAddFiles(e.dataTransfer.files)
  }

  const handleUpload = async () => {
    if (selectedFiles.length === 0) return
    setUploading(true)
    setProgress(0)
    setError('')
    try {
      const res = await invoicesAPI.upload(selectedFiles, (evt) => {
        if (evt.total) {
          setProgress(Math.round((evt.loaded * 100) / evt.total))
        }
      })
      setUploadedResults(res.data.invoices || [])
      setSelectedFiles([])
      await loadHistory()
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to upload files'))
    } finally {
      setUploading(false)
    }
  }

  const handleRunExtraction = async (invoiceId) => {
    setExtractingIds((prev) => ({ ...prev, [invoiceId]: true }))
    setError('')
    try {
      await invoicesAPI.extract(invoiceId)
      navigate(`/invoices/${invoiceId}`)
    } catch (err) {
      setError(getErrorMessage(err, 'OCR / AI extraction failed'))
    } finally {
      setExtractingIds((prev) => ({ ...prev, [invoiceId]: false }))
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Upload Invoices & Receipts
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Drag and drop PDFs, JPG/PNG images, or receipt screenshots. Supports batch uploads up to 15 MB per file.
        </p>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Drag and drop zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDragActive(true)
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-10 text-center transition ${
          dragActive
            ? 'border-amber-500 bg-amber-50/50'
            : 'border-slate-300 bg-white hover:border-slate-400 hover:bg-slate-50/60'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".pdf,.jpg,.jpeg,.png,.webp"
          className="hidden"
          onChange={(e) => validateAndAddFiles(e.target.files)}
        />
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-900 text-amber-400 shadow-sm">
          <UploadCloud className="h-7 w-7" />
        </div>
        <h2 className="mt-4 text-base font-bold text-slate-900">
          Drop invoice files here, or click to browse
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Accepted formats: PDF, JPG, JPEG, PNG, WEBP • Multiple files supported
        </p>
      </div>

      {/* Selected queue */}
      {selectedFiles.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              Queued Files ({selectedFiles.length})
            </h3>
            <button
              type="button"
              onClick={() => setSelectedFiles([])}
              className="text-xs font-medium text-slate-500 hover:text-rose-600"
            >
              Clear Queue
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {selectedFiles.map((file, idx) => (
              <div key={`${file.name}-${idx}`} className="flex items-center justify-between py-2.5">
                <div className="flex items-center gap-3">
                  {file.type === 'application/pdf' ? (
                    <FileText className="h-5 w-5 text-rose-500" />
                  ) : (
                    <ImageIcon className="h-5 w-5 text-sky-500" />
                  )}
                  <div>
                    <p className="text-sm font-medium text-slate-900">{file.name}</p>
                    <p className="text-xs text-slate-500">{formatBytes(file.size)}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedFiles((prev) => prev.filter((_, i) => i !== idx))
                  }
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-rose-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>

          {uploading && (
            <div className="mt-4">
              <div className="mb-1 flex justify-between text-xs font-semibold text-slate-600">
                <span>Uploading securely...</span>
                <span>{progress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full bg-amber-400 transition-all duration-200"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          <div className="mt-4 flex justify-end">
            <button
              type="button"
              disabled={uploading}
              onClick={handleUpload}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
            >
              {uploading ? 'Uploading...' : `Upload ${selectedFiles.length} File(s)`}
            </button>
          </div>
        </div>
      )}

      {/* Newly uploaded results */}
      {uploadedResults.length > 0 && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-5">
          <div className="mb-3 flex items-center gap-2 text-emerald-800">
            <CheckCircle2 className="h-5 w-5" />
            <h3 className="text-sm font-bold">
              Successfully Uploaded {uploadedResults.length} File(s)
            </h3>
          </div>
          <div className="space-y-2.5">
            {uploadedResults.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-col justify-between gap-3 rounded-lg border border-emerald-200 bg-white p-3.5 sm:flex-row sm:items-center"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {inv.original_filename}
                  </p>
                  <p className="text-xs text-slate-500">
                    ID #{inv.id} • {formatBytes(inv.file_size)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={Boolean(extractingIds[inv.id])}
                    onClick={() => handleRunExtraction(inv.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3.5 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-amber-300 disabled:opacity-60"
                  >
                    {extractingIds[inv.id] ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Extracting...
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5" />
                        Run OCR & AI Extraction
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(`/invoices/${inv.id}`)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Open <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Upload History */}
      <div className="rounded-xl border border-slate-200/80 bg-white shadow-xs">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="text-base font-bold text-slate-900">Upload History</h2>
          <p className="text-xs text-slate-500">
            Securely stored files associated with your account
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold text-slate-500 uppercase">
                <th className="px-5 py-3">File Name</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Size</th>
                <th className="px-4 py-3">Uploaded At</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {history.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-sm text-slate-500">
                    No upload history found.
                  </td>
                </tr>
              ) : (
                history.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 font-medium text-slate-900">
                      {item.original_filename}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 uppercase">
                      {item.file_type}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {formatBytes(item.file_size)}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {formatDate(item.created_at)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={item.status} size="xs" />
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => navigate(`/invoices/${item.id}`)}
                        className="text-xs font-semibold text-sky-600 hover:text-sky-700"
                      >
                        Review
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
