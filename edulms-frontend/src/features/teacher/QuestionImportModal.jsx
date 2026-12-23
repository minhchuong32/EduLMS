import { useRef, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react'
import questionApi from '@/api/questionApi'

const MAX_FILE_SIZE = 5 * 1024 * 1024

const DIFFICULTY_LABELS = {
  easy: 'Dễ',
  medium: 'Trung bình',
  hard: 'Khó',
  nhan_biet: 'Nhận biết',
  thong_hieu: 'Thông hiểu',
  van_dung: 'Vận dụng',
  van_dung_cao: 'Vận dụng cao',
}

const getErrorMessage = (err, fallback) =>
  err?.message || err?.response?.data?.message || fallback

/**
 * Modal import ngân hàng câu hỏi từ file Excel (.xlsx)
 * Quy trình 2 bước: (1) Kiểm tra file (dryRun) → (2) Xác nhận import các dòng hợp lệ
 */
const QuestionImportModalContent = ({ onClose, subjects = [], defaultSubjectId = '', onImported }) => {
  const fileInputRef = useRef(null)
  const [subjectId, setSubjectId] = useState(() => {
    const isDefaultAllowed = subjects.some((s) => s._id === defaultSubjectId)
    return isDefaultAllowed ? defaultSubjectId : subjects[0]?._id || ''
  })
  const [file, setFile] = useState(null)
  const [isDragging, setIsDragging] = useState(false)
  const [checkResult, setCheckResult] = useState(null)
  const [importResult, setImportResult] = useState(null)
  const [error, setError] = useState('')
  const [checking, setChecking] = useState(false)
  const [importing, setImporting] = useState(false)
  const [downloading, setDownloading] = useState(false)

  const busy = checking || importing

  const resetResults = () => {
    setCheckResult(null)
    setImportResult(null)
    setError('')
  }

  const handleSelectFile = (selected) => {
    resetResults()
    if (!selected) return
    if (!selected.name.toLowerCase().endsWith('.xlsx')) {
      setFile(null)
      setError('Chỉ hỗ trợ file Excel định dạng .xlsx')
      return
    }
    if (selected.size > MAX_FILE_SIZE) {
      setFile(null)
      setError('File vượt quá dung lượng tối đa 5MB')
      return
    }
    setFile(selected)
  }

  const handleDrop = (e) => {
    e.preventDefault()
    setIsDragging(false)
    if (busy) return
    handleSelectFile(e.dataTransfer.files?.[0])
  }

  const handleDownloadTemplate = async () => {
    try {
      setDownloading(true)
      const blob = await questionApi.downloadImportTemplate()
      const url = window.URL.createObjectURL(new Blob([blob]))
      const link = document.createElement('a')
      link.href = url
      link.download = 'mau_import_ngan_hang_cau_hoi.xlsx'
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
    } catch (err) {
      setError(getErrorMessage(err, 'Không tải được file mẫu'))
    } finally {
      setDownloading(false)
    }
  }

  const handleCheck = async () => {
    if (!subjectId) {
      setError('Vui lòng chọn môn học')
      return
    }
    if (!file) {
      setError('Vui lòng chọn file Excel (.xlsx)')
      return
    }
    try {
      setChecking(true)
      resetResults()
      const res = await questionApi.importQuestions(subjectId, file, { dryRun: true })
      setCheckResult(res?.data || null)
    } catch (err) {
      setError(getErrorMessage(err, 'Không kiểm tra được file Excel'))
    } finally {
      setChecking(false)
    }
  }

  const handleImport = async () => {
    if (!checkResult?.validCount) return
    try {
      setImporting(true)
      setError('')
      const res = await questionApi.importQuestions(subjectId, file, { dryRun: false })
      const data = res?.data || null
      setImportResult(data)
      if (data?.successCount > 0) {
        onImported?.(data.successCount, subjectId)
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Import câu hỏi thất bại'))
    } finally {
      setImporting(false)
    }
  }

  const resultErrors = importResult?.errors || checkResult?.errors || []
  const selectedSubject = subjects.find((s) => s._id === subjectId)

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 p-0 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="question-import-title"
        className="bg-white w-full sm:max-w-3xl max-h-[95vh] sm:max-h-[90vh] rounded-t-2xl sm:rounded-2xl shadow-xl flex flex-col"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-200">
          <div>
            <h2 id="question-import-title" className="text-lg font-bold text-slate-800 flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-blue-600" />
              Import câu hỏi từ Excel
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Kiểm tra file trước, sau đó xác nhận để thêm các câu hỏi hợp lệ vào ngân hàng môn học.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Đóng"
            className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Bước 1: chọn môn + file */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label htmlFor="import-subject" className="block text-xs font-semibold text-slate-700 mb-1">
                Môn học <span className="text-rose-500">*</span>
              </label>
              <select
                id="import-subject"
                value={subjectId}
                onChange={(e) => {
                  setSubjectId(e.target.value)
                  resetResults()
                }}
                disabled={busy}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
              >
                {subjects.length === 0 && <option value="">Chưa được phân công môn học nào</option>}
                {subjects.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name}
                    {s.code ? ` (${s.code})` : ''}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end">
              <button
                type="button"
                onClick={handleDownloadTemplate}
                disabled={downloading}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-sm font-semibold border border-slate-300 text-slate-700 rounded-xl hover:bg-slate-50 disabled:opacity-60"
              >
                <Download className="w-4 h-4" />
                {downloading ? 'Đang tải...' : 'Tải file Excel mẫu'}
              </button>
            </div>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault()
              if (!busy) setIsDragging(true)
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-xl p-5 text-center transition-colors ${
              isDragging ? 'border-blue-500 bg-blue-50' : 'border-slate-300 bg-slate-50'
            }`}
          >
            <Upload className="w-8 h-8 text-slate-400 mx-auto mb-2" />
            {file ? (
              <p className="text-sm text-slate-800 font-semibold break-all">
                {file.name}{' '}
                <span className="font-normal text-slate-500">({(file.size / 1024).toFixed(1)} KB)</span>
              </p>
            ) : (
              <p className="text-sm text-slate-600">Kéo thả file .xlsx vào đây hoặc</p>
            )}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={busy}
              className="mt-2 text-sm font-semibold text-blue-600 hover:underline disabled:opacity-60"
            >
              {file ? 'Chọn file khác' : 'Chọn file từ máy tính'}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="hidden"
              data-testid="question-import-file"
              onChange={(e) => {
                handleSelectFile(e.target.files?.[0])
                e.target.value = ''
              }}
            />
            <p className="text-[11px] text-slate-500 mt-2">
              Cột: Chương, Độ khó, Nội dung câu hỏi, Phương án A–F, Đáp án đúng (A–F), Giải thích. Tối đa 500 câu, 5MB.
            </p>
          </div>

          {error && (
            <div role="alert" className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-800">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Kết quả import thật */}
          {importResult && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-600" />
              <span>
                Đã thêm <strong>{importResult.successCount}</strong>/{importResult.totalRows} câu hỏi vào ngân hàng môn{' '}
                <strong>{selectedSubject?.name}</strong>
                {importResult.errorCount > 0 && <> · {importResult.errorCount} dòng bị bỏ qua (xem chi tiết bên dưới)</>}.
              </span>
            </div>
          )}

          {/* Tóm tắt kiểm tra */}
          {checkResult && !importResult && (
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-3 rounded-xl border border-slate-200">
                <p className="text-xs text-slate-500">Tổng số dòng</p>
                <p className="text-xl font-bold text-slate-800">{checkResult.totalRows}</p>
              </div>
              <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/50">
                <p className="text-xs text-emerald-700">Hợp lệ</p>
                <p className="text-xl font-bold text-emerald-700">{checkResult.validCount}</p>
              </div>
              <div className="p-3 rounded-xl border border-rose-200 bg-rose-50/50">
                <p className="text-xs text-rose-700">Có lỗi</p>
                <p className="text-xl font-bold text-rose-700">{checkResult.errorCount}</p>
              </div>
            </div>
          )}

          {/* Danh sách lỗi theo dòng */}
          {(checkResult || importResult) && resultErrors.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-slate-800 mb-2">Dòng có lỗi (sẽ không được import)</h3>
              <div className="border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3 py-2 text-left w-16">Dòng</th>
                      <th className="px-3 py-2 text-left">Nội dung</th>
                      <th className="px-3 py-2 text-left">Lý do</th>
                    </tr>
                  </thead>
                  <tbody>
                    {resultErrors.map((e) => (
                      <tr key={e.row} className="border-t border-slate-100 align-top">
                        <td className="px-3 py-2 font-semibold text-slate-700">{e.row}</td>
                        <td className="px-3 py-2 text-slate-600 min-w-[140px]">{e.content || '—'}</td>
                        <td className="px-3 py-2 text-rose-700 min-w-[180px]">
                          <ul className="list-disc pl-4 space-y-0.5">
                            {e.messages.map((m) => (
                              <li key={m}>{m}</li>
                            ))}
                          </ul>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Xem trước các câu hợp lệ */}
          {checkResult && !importResult && checkResult.preview?.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-slate-800 mb-2">
                Xem trước câu hỏi hợp lệ
                {checkResult.validCount > checkResult.preview.length && (
                  <span className="font-normal text-slate-500"> (hiển thị {checkResult.preview.length}/{checkResult.validCount})</span>
                )}
              </h3>
              <div className="border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3 py-2 text-left w-16">Dòng</th>
                      <th className="px-3 py-2 text-left">Chương</th>
                      <th className="px-3 py-2 text-left">Độ khó</th>
                      <th className="px-3 py-2 text-left">Nội dung</th>
                      <th className="px-3 py-2 text-left">Đáp án</th>
                    </tr>
                  </thead>
                  <tbody>
                    {checkResult.preview.map((q) => (
                      <tr key={q.row} className="border-t border-slate-100 align-top">
                        <td className="px-3 py-2 font-semibold text-slate-700">{q.row}</td>
                        <td className="px-3 py-2 text-slate-600 min-w-[110px]">{q.chapter}</td>
                        <td className="px-3 py-2 text-slate-600 whitespace-nowrap">
                          {DIFFICULTY_LABELS[q.difficulty] || q.difficulty}
                        </td>
                        <td className="px-3 py-2 text-slate-800 min-w-[200px]">{q.content}</td>
                        <td className="px-3 py-2 text-slate-800 min-w-[120px]">
                          <strong>{String.fromCharCode(65 + q.correctIndex)}.</strong> {q.options[q.correctIndex]}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 px-5 py-4 border-t border-slate-200">
          {importResult ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setFile(null)
                  resetResults()
                }}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold border border-slate-300 text-slate-700 rounded-xl hover:bg-slate-50"
              >
                <RotateCcw className="w-4 h-4" />
                Import file khác
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 text-sm font-semibold bg-blue-600 text-white rounded-xl hover:bg-blue-700"
              >
                Hoàn tất
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                disabled={busy}
                className="px-4 py-2.5 text-sm font-semibold border border-slate-300 text-slate-700 rounded-xl hover:bg-slate-50 disabled:opacity-60"
              >
                Hủy
              </button>
              {checkResult ? (
                <button
                  type="button"
                  onClick={handleImport}
                  disabled={busy || !checkResult.validCount}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold bg-blue-600 text-white rounded-xl hover:bg-blue-700 disabled:opacity-60"
                >
                  <Upload className="w-4 h-4" />
                  {importing ? 'Đang import...' : `Import ${checkResult.validCount} câu hỏi hợp lệ`}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleCheck}
                  disabled={busy || !file || !subjectId}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold bg-blue-600 text-white rounded-xl hover:bg-blue-700 disabled:opacity-60"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {checking ? 'Đang kiểm tra...' : 'Kiểm tra file'}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export const QuestionImportModal = ({ open, ...props }) => {
  if (!open) return null
  return <QuestionImportModalContent {...props} />
}

export default QuestionImportModal

