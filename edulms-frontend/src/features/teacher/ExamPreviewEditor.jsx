import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, RefreshCw, Save, Send, Trash2 } from 'lucide-react'

const ASSESSMENT_TYPES = [
  { value: 'practice', label: 'Luyện tập' },
  { value: 'oral', label: 'Kiểm tra miệng' },
  { value: '15min', label: 'Kiểm tra 15 phút' },
  { value: 'regular', label: 'Kiểm tra thường xuyên' },
  { value: '45min', label: 'Kiểm tra 1 tiết (45p)' },
  { value: 'midterm', label: 'Thi giữa kỳ' },
  { value: 'final', label: 'Thi cuối kỳ' },
]
const localDateValue = value => {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

/**
 * ExamPreviewEditor — Xem trước & chỉnh sửa trực tiếp toàn bộ bộ đề và cấu hình thi
 */
export default function ExamPreviewEditor({
  initialExam = {},
  initialQuestions = [],
  classOptions = [],
  onSaveDraft,
  onPublish,
  onReplaceQuestion,
}) {
  const [settings, setSettings] = useState({
    title: initialExam.title || '',
    description: initialExam.description || '',
    assessmentType: initialExam.assessmentType || 'regular',
    semester: initialExam.semester || 'HK1',
    examMode: initialExam.examMode || 'official',
    duration: initialExam.duration || 45,
    maxAttempts: initialExam.maxAttempts || 1,
    startTime: initialExam.startTime || '',
    endTime: initialExam.endTime || '',
    scoreWeight: initialExam.scoreWeight || 10,
    passingScore: initialExam.passingScore || 5,
    shuffleQuestions: Boolean(initialExam.shuffleQuestions),
    shuffleOptions: Boolean(initialExam.shuffleOptions),
    showResultImmediately: initialExam.showResultImmediately !== false,
    showExplanationAfterSubmit: initialExam.showExplanationAfterSubmit !== false,
    teachingAssignments: initialExam.teachingAssignments || [],
    antiCheat: {
      enableTabSwitchWarning: Boolean(
        initialExam.antiCheat?.enableTabSwitchWarning
      ),
      maxTabSwitches: initialExam.antiCheat?.maxTabSwitches || 3,
      requireFullscreen: Boolean(initialExam.antiCheat?.requireFullscreen),
      autoSubmitOnViolation: Boolean(
        initialExam.antiCheat?.autoSubmitOnViolation
      ),
    },
  })

  const [questions, setQuestions] = useState(initialQuestions)
  const [submitting, setSubmitting] = useState(false)

  const stats = useMemo(() => {
    const totalPoints = questions.reduce(
      (sum, q) => sum + (Number(q.points) || 1),
      0
    )
    const byDifficulty = {}
    questions.forEach((q) => {
      const key = q.difficulty || 'medium'
      byDifficulty[key] = (byDifficulty[key] || 0) + 1
    })
    return { count: questions.length, totalPoints, byDifficulty }
  }, [questions])

  const updateSettings = (patch) =>
    setSettings((prev) => ({ ...prev, ...patch }))

  const updateAntiCheat = (patch) =>
    setSettings((prev) => ({
      ...prev,
      antiCheat: { ...prev.antiCheat, ...patch },
    }))

  const toggleClass = (id) => {
    const exists = settings.teachingAssignments.includes(id)
    updateSettings({
      teachingAssignments: exists
        ? settings.teachingAssignments.filter((x) => x !== id)
        : [...settings.teachingAssignments, id],
    })
  }

  const moveQuestion = (idx, dir) => {
    const target = idx + dir
    if (target < 0 || target >= questions.length) return
    const next = [...questions]
    const [moved] = next.splice(idx, 1)
    next.splice(target, 0, moved)
    setQuestions(next)
  }

  const removeQuestion = (idx) => {
    setQuestions((prev) => prev.filter((_, i) => i !== idx))
  }

  const updatePoints = (idx, points) => {
    setQuestions((prev) =>
      prev.map((q, i) => (i === idx ? { ...q, points: Number(points) || 1 } : q))
    )
  }

  const handleAction = async (fn) => {
    if (!fn) return
    setSubmitting(true)
    try {
      await fn({
        ...settings,
        questionIds: questions.map((q) => q._id || q.id),
        questions,
      })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
      {/* Cột trái (2/3): Danh sách câu hỏi xem trước & chỉnh sửa trực tiếp */}
      <div className="xl:col-span-2 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white px-5 py-3 shadow-sm">
          <div className="text-sm text-gray-700">
            <strong>{stats.count}</strong> câu hỏi • Tổng điểm:{' '}
            <strong
              className={
                Math.abs(stats.totalPoints - settings.scoreWeight) > 0.01
                  ? 'text-amber-600'
                  : 'text-green-600'
              }
            >
              {stats.totalPoints.toFixed(2)}/{settings.scoreWeight}
            </strong>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            {Object.entries(stats.byDifficulty).map(([k, v]) => (
              <span
                key={k}
                className="rounded-full bg-gray-100 px-2.5 py-0.5 text-gray-700"
              >
                {k}: {v}
              </span>
            ))}
          </div>
        </div>

        {questions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-300 p-8 text-center text-sm text-gray-500">
            Chưa có câu hỏi nào trong đề.
          </div>
        ) : (
          questions.map((q, idx) => (
            <div
              key={q._id || q.id || idx}
              className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm flex flex-col gap-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className="text-sm font-bold text-blue-700">
                      Câu {idx + 1}
                    </span>
                    <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
                      {q.type || 'single_choice'}
                    </span>
                    <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                      {q.difficulty}
                    </span>
                  </div>
                  <p className="text-sm text-gray-900 whitespace-pre-wrap">
                    {q.content}
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <input
                    type="number"
                    step="0.25"
                    min="0.1"
                    value={q.points ?? 1}
                    onChange={(e) => updatePoints(idx, e.target.value)}
                    title="Điểm câu hỏi"
                    className="w-16 rounded border border-gray-300 px-2 py-1 text-xs text-center"
                  />
                  <button
                    type="button"
                    onClick={() => moveQuestion(idx, -1)}
                    disabled={idx === 0}
                    className="p-1.5 rounded border border-gray-200 hover:bg-gray-50 disabled:opacity-40"
                    title="Lên trên"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveQuestion(idx, 1)}
                    disabled={idx === questions.length - 1}
                    className="p-1.5 rounded border border-gray-200 hover:bg-gray-50 disabled:opacity-40"
                    title="Xuống dưới"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  {onReplaceQuestion && (
                    <button
                      type="button"
                      onClick={() => onReplaceQuestion(q, idx)}
                      className="p-1.5 rounded border border-gray-200 text-blue-600 hover:bg-blue-50"
                      title="Đổi câu khác"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => removeQuestion(idx)}
                    className="p-1.5 rounded border border-gray-200 text-red-500 hover:bg-red-50"
                    title="Xóa khỏi đề"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Cột phải (1/3): Thiết lập toàn bộ đề thi */}
      <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm flex flex-col gap-4 h-fit">
        <h3 className="font-semibold text-gray-900">Thiết lập bộ đề</h3>

        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-gray-700">Tiêu đề đề kiểm tra</span>
          <input
            type="text"
            value={settings.title}
            onChange={(e) => updateSettings({ title: e.target.value })}
            className="rounded-lg border border-gray-300 px-3 py-2"
          />
        </label>

        <div className="grid grid-cols-2 gap-3 text-sm">
          <label className="flex flex-col gap-1">
            <span className="font-medium text-gray-700">Hình thức THPT</span>
            <select
              value={settings.assessmentType}
              onChange={(e) =>
                updateSettings({ assessmentType: e.target.value })
              }
              className="rounded-lg border border-gray-300 px-2.5 py-2"
            >
              {ASSESSMENT_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-medium text-gray-700">Học kỳ</span>
            <select
              value={settings.semester}
              onChange={(e) => updateSettings({ semester: e.target.value })}
              className="rounded-lg border border-gray-300 px-2.5 py-2"
            >
              <option value="HK1">HK1</option>
              <option value="HK2">HK2</option>
              <option value="CaNam">Cả năm</option>
            </select>
          </label>
        </div>

        <div className="grid grid-cols-2 gap-3 text-sm">
          <label className="flex flex-col gap-1">
            <span className="font-medium text-gray-700">Thời gian (phút)</span>
            <input
              type="number"
              min="1"
              value={settings.duration}
              onChange={(e) =>
                updateSettings({ duration: Number(e.target.value) || 45 })
              }
              className="rounded-lg border border-gray-300 px-3 py-2"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-medium text-gray-700">Số lần làm</span>
            <input
              type="number"
              min="1"
              value={settings.maxAttempts}
              onChange={(e) =>
                updateSettings({ maxAttempts: Number(e.target.value) || 1 })
              }
              className="rounded-lg border border-gray-300 px-3 py-2"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          {['startTime', 'endTime'].map((key, i) => <label key={key} className="flex flex-col gap-1">
            {i === 0 ? 'Mở đề' : 'Đóng đề'}
            <input type="datetime-local" className="border rounded px-3 py-2" value={localDateValue(settings[key])}
              onChange={e => updateSettings({ [key]: e.target.value ? new Date(e.target.value).toISOString() : '' })} />
          </label>)}
        </div>

        {classOptions.length > 0 && (
          <div className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium text-gray-700">
              Áp dụng cho các lớp
            </span>
            <div className="max-h-32 overflow-y-auto rounded-lg border border-gray-200 p-2 flex flex-col gap-1">
              {classOptions.map((cls) => (
                <label key={cls.value} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={settings.teachingAssignments.includes(cls.value)}
                    onChange={() => toggleClass(cls.value)}
                  />
                  <span>{cls.label}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-col gap-2 text-sm text-gray-700 border-t border-gray-100 pt-3">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={settings.shuffleQuestions}
              onChange={(e) =>
                updateSettings({ shuffleQuestions: e.target.checked })
              }
            />
            Trộn thứ tự câu hỏi
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={settings.shuffleOptions}
              onChange={(e) =>
                updateSettings({ shuffleOptions: e.target.checked })
              }
            />
            Trộn thứ tự đáp án
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={settings.antiCheat.enableTabSwitchWarning}
              onChange={(e) =>
                updateAntiCheat({ enableTabSwitchWarning: e.target.checked })
              }
            />
            Cảnh báo khi học sinh chuyển tab
          </label>
          <label className="flex items-center gap-2">
            Số lần chuyển tab tối đa
            <input type="number" min="1" max="50" className="border rounded px-2 py-1 w-20"
              value={settings.antiCheat.maxTabSwitches}
              onChange={e => updateAntiCheat({ maxTabSwitches: Number(e.target.value) || 1 })} />
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={settings.antiCheat.autoSubmitOnViolation}
              onChange={(e) =>
                updateAntiCheat({ autoSubmitOnViolation: e.target.checked })
              }
            />
            Tự nộp bài khi vi phạm quá số lần
          </label>
        </div>

        <div className="flex flex-col gap-2 pt-2 border-t border-gray-100">
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleAction(onSaveDraft)}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50 disabled:opacity-60"
          >
            <Save className="w-4 h-4" /> Lưu bản nháp
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleAction(onPublish)}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
          >
            <Send className="w-4 h-4" /> Phát hành ngay
          </button>
        </div>
      </div>
    </div>
  )
}
