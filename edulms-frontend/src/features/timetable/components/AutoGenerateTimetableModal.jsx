import { useState } from 'react'
import {
  X,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Calendar,
  Layers,
} from 'lucide-react'
import timetableApi from '@/api/timetableApi'

/* ============================================================================
   HẰNG SỐ CẤU HÌNH TẠO THỜI KHÓA BIỂU TỰ ĐỘNG (Dễ dàng tùy chỉnh)
============================================================================ */
const DEFAULT_PRIORITY_CODES = ['TIN', 'QP', 'TOAN', 'VAN', 'ANH', 'AV']
const PRIORITY_SUBJECT_CHOICES = ['TIN', 'QP', 'TOAN', 'VAN', 'ANH', 'AV', 'LY', 'HOA']
const DEFAULT_MAX_PERIODS_PER_SESSION = 2
const DEFAULT_INCLUDE_AFTERNOON = true
const DEFAULT_INCLUDE_SATURDAY = true
const DEFAULT_REPLACE_EXISTING = true
const MORNING_PERIOD_LABEL = 'Buổi sáng đủ 5 tiết (1–5)'
const AFTERNOON_PERIOD_LABEL = 'Xếp cả buổi chiều (Tiết 6–10)'

const AutoGenerateTimetableModalContent = ({
  academicYear = '2025-2026',
  semester = 'CaNam',
  selectedClass = null,
  onClose,
  onGenerated,
}) => {
  const [scope, setScope] = useState('all') // 'all' | 'class'
  const [replaceExisting, setReplaceExisting] = useState(DEFAULT_REPLACE_EXISTING)
  const [includeAfternoon, setIncludeAfternoon] = useState(DEFAULT_INCLUDE_AFTERNOON)
  const [includeSaturday, setIncludeSaturday] = useState(DEFAULT_INCLUDE_SATURDAY)
  const [priorityCodes, setPriorityCodes] = useState(DEFAULT_PRIORITY_CODES)
  const [generating, setGenerating] = useState(false)
  const [errorMsg, setErrorMsg] = useState(null)
  const [result, setResult] = useState(null)

  const togglePriorityCode = (code) => {
    setPriorityCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    )
  }

  const handleGenerate = async () => {
    setErrorMsg(null)
    setResult(null)
    setGenerating(true)

    try {
      const payload = {
        academicYear,
        semester,
        class: scope === 'class' && selectedClass?._id ? selectedClass._id : undefined,
        replaceExisting,
        includeAfternoon,
        includeSaturday,
        maxPeriodsPerSession: DEFAULT_MAX_PERIODS_PER_SESSION,
        prioritySubjectCodes: priorityCodes,
      }

      const res = await timetableApi.autoGenerateTimetable(payload)
      const data = res?.data?.data || res?.data || {}
      setResult(data)
      onGenerated?.(data)
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        err.message ||
        'Không thể tạo thời khóa biểu tự động!'
      setErrorMsg(msg)
    } finally {
      setGenerating(false)
    }
  }

  const semesterLabel =
    semester === 'HK1' ? 'Học kỳ 1' : semester === 'HK2' ? 'Học kỳ 2' : 'Cả năm'

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auto-gen-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between pb-3.5 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 id="auto-gen-title" className="text-base font-bold text-slate-900">
                Tạo thời khóa biểu tự động
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Phân bổ tự động từ danh sách Phân công giảng dạy, tránh trùng lịch giáo viên và lớp học
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4 text-xs">
          {/* Thông tin năm học & học kỳ */}
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-700">
            <Calendar className="w-4 h-4 text-slate-500 shrink-0" />
            <span>
              Năm học: <strong>{academicYear}</strong> &nbsp;|&nbsp; Học kỳ:{' '}
              <strong>{semesterLabel}</strong>
            </span>
          </div>

          {/* Phạm vi tạo */}
          <div>
            <p className="font-semibold text-slate-700 mb-2 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-slate-500" />
              Phạm vi áp dụng
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label
                className={`flex items-center gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors ${
                  scope === 'all'
                    ? 'border-indigo-500 bg-indigo-50/70 text-indigo-900'
                    : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                }`}
              >
                <input
                  type="radio"
                  name="autogen-scope"
                  checked={scope === 'all'}
                  onChange={() => setScope('all')}
                  className="accent-indigo-600"
                />
                <div>
                  <p className="font-bold">Toàn bộ các lớp</p>
                  <p className="text-[10px] opacity-80">Xếp đồng bộ cho mọi lớp có phân công</p>
                </div>
              </label>

              <label
                className={`flex items-center gap-2.5 p-3 rounded-xl border transition-colors ${
                  !selectedClass
                    ? 'border-slate-100 bg-slate-50 text-slate-400 cursor-not-allowed'
                    : scope === 'class'
                      ? 'border-indigo-500 bg-indigo-50/70 text-indigo-900 cursor-pointer'
                      : 'border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer'
                }`}
              >
                <input
                  type="radio"
                  name="autogen-scope"
                  checked={scope === 'class'}
                  disabled={!selectedClass}
                  onChange={() => setScope('class')}
                  className="accent-indigo-600"
                />
                <div>
                  <p className="font-bold">
                    {selectedClass ? `Chỉ lớp ${selectedClass.name}` : 'Chỉ lớp đang chọn'}
                  </p>
                  <p className="text-[10px] opacity-80">
                    {selectedClass
                      ? 'Giữ nguyên lịch các lớp khác'
                      : 'Hãy chọn một lớp trước'}
                  </p>
                </div>
              </label>
            </div>
          </div>

          {/* Tùy chọn thuật toán */}
          <div className="space-y-2">
            <p className="font-semibold text-slate-700">Tùy chọn xếp lịch</p>

            <label className="flex items-start gap-2.5 p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
              <input
                type="checkbox"
                checked={replaceExisting}
                onChange={(e) => setReplaceExisting(e.target.checked)}
                className="mt-0.5 accent-indigo-600"
              />
              <div>
                <p className="font-semibold text-slate-800">Thay thế thời khóa biểu cũ</p>
                <p className="text-[11px] text-slate-500">
                  Xóa mềm các tiết hiện có trong phạm vi đã chọn trước khi sinh lịch mới.
                </p>
              </div>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeAfternoon}
                  onChange={(e) => setIncludeAfternoon(e.target.checked)}
                  className="accent-indigo-600"
                />
                <span className="font-medium text-slate-700">{AFTERNOON_PERIOD_LABEL}</span>
              </label>

              <label className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeSaturday}
                  onChange={(e) => setIncludeSaturday(e.target.checked)}
                  className="accent-indigo-600"
                />
                <span className="font-medium text-slate-700">Xếp cả Thứ Bảy</span>
              </label>
            </div>
            <p className="text-[11px] text-slate-500">
              {MORNING_PERIOD_LABEL}
              {includeAfternoon ? ', buổi chiều đủ 5 tiết (6–10).' : ' (chỉ xếp buổi sáng).'}
            </p>
          </div>

          {/* Môn ưu tiên tiết đôi */}
          <div>
            <p className="font-semibold text-slate-700 mb-1.5">
              Môn ưu tiên xếp tiết đôi liên tiếp (tối đa {DEFAULT_MAX_PERIODS_PER_SESSION} tiết/buổi)
            </p>
            <div className="flex flex-wrap gap-1.5">
              {PRIORITY_SUBJECT_CHOICES.map((code) => {
                const active = priorityCodes.includes(code)
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => togglePriorityCode(code)}
                    aria-pressed={active}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                      active
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {code}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Cảnh báo nếu thay thế */}
          {replaceExisting && !result && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <p className="text-[11px] leading-relaxed">
                Các tiết học hiện tại của{' '}
                <strong>
                  {scope === 'all' ? 'toàn bộ các lớp' : `lớp ${selectedClass?.name || ''}`}
                </strong>{' '}
                trong năm học <strong>{academicYear}</strong> ({semesterLabel}) sẽ được thay thế.
              </p>
            </div>
          )}

          {/* Báo lỗi */}
          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span className="font-medium">{errorMsg}</span>
            </div>
          )}

          {/* Kết quả sau khi tạo */}
          {result && (
            <div
              role="status"
              className={`p-3.5 rounded-xl border space-y-2 ${
                result.unscheduled?.length > 0
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-900'
              }`}
            >
              <div className="flex items-center gap-2 font-bold">
                <CheckCircle2
                  className={`w-4 h-4 shrink-0 ${
                    result.unscheduled?.length > 0 ? 'text-amber-600' : 'text-emerald-600'
                  }`}
                />
                <span>Đã hoàn tất tạo thời khóa biểu tự động!</span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center pt-1">
                <div className="bg-white/80 rounded-lg p-2">
                  <p className="text-[10px] text-slate-500">Phân công</p>
                  <p className="text-sm font-extrabold text-slate-900">{result.totalAssignments}</p>
                </div>
                <div className="bg-white/80 rounded-lg p-2">
                  <p className="text-[10px] text-slate-500">Tiết đã xếp</p>
                  <p className="text-sm font-extrabold text-emerald-700">{result.totalScheduled}</p>
                </div>
                <div className="bg-white/80 rounded-lg p-2">
                  <p className="text-[10px] text-slate-500">Tiết cũ đã thay</p>
                  <p className="text-sm font-extrabold text-slate-700">{result.replacedCount}</p>
                </div>
              </div>

              {result.unscheduled?.length > 0 && (
                <div className="pt-1.5 border-t border-amber-200/70">
                  <p className="font-semibold text-[11px] mb-1">
                    Các phân công chưa xếp đủ ({result.unscheduled.length}):
                  </p>
                  <ul className="space-y-1 max-h-28 overflow-y-auto text-[11px]">
                    {result.unscheduled.map((item, idx) => (
                      <li key={item.assignmentId || idx} className="bg-white/70 rounded px-2 py-1">
                        <strong>{item.className}</strong> — {item.subjectName} (GV: {item.teacherName}):
                        đã xếp {item.scheduledPeriods}/{item.requestedPeriods} tiết (thiếu{' '}
                        <strong>{item.missingPeriods}</strong>)
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Buttons */}
        <div className="mt-5 pt-3.5 border-t border-slate-100 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
          >
            {result ? 'Đóng' : 'Hủy'}
          </button>

          <button
            type="button"
            onClick={handleGenerate}
            disabled={generating}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-colors disabled:opacity-60"
          >
            {generating ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Đang tạo TKB...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                <span>{result ? 'Tạo lại' : 'Bắt đầu tạo tự động'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}

export const AutoGenerateTimetableModal = ({ isOpen, ...props }) => {
  if (!isOpen) return null
  return <AutoGenerateTimetableModalContent {...props} />
}

export default AutoGenerateTimetableModal
