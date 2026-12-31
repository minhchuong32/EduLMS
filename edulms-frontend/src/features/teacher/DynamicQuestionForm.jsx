import { useMemo, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  Plus,
  Save,
  Trash2,
} from 'lucide-react'
import ExamQuestion from '../student/exam/ExamQuestion'

const QUESTION_TYPES = [
  { value: 'single_choice', label: 'Chọn 1 đáp án đúng' },
  { value: 'multiple_choice', label: 'Chọn nhiều đáp án đúng' },
  { value: 'true_false', label: 'Đúng / Sai' },
  { value: 'short_answer', label: 'Trả lời ngắn / Điền khuyết' },
  { value: 'essay', label: 'Tự luận trực tiếp' },
  { value: 'matching', label: 'Nối cặp' },
  { value: 'ordering', label: 'Sắp xếp thứ tự' },
]

const DIFFICULTIES = [
  { value: 'nhan_biet', label: 'Nhận biết' },
  { value: 'thong_hieu', label: 'Thông hiểu' },
  { value: 'van_dung', label: 'Vận dụng' },
  { value: 'van_dung_cao', label: 'Vận dụng cao' },
]

const DEFAULT_FORM = {
  type: 'single_choice',
  chapter: '',
  difficulty: 'thong_hieu',
  content: '',
  points: 1,
  options: ['', '', '', ''],
  correctIndex: 0,
  correctIndices: [],
  trueFalseMode: 'simple',
  trueFalseAnswer: true,
  trueFalseStatements: [
    { text: '', isTrue: true },
    { text: '', isTrue: false },
  ],
  shortAnswers: [''],
  sampleAnswer: '',
  matchingPairs: [
    { left: '', right: '' },
    { left: '', right: '' },
  ],
  orderingItems: ['', ''],
  explanation: '',
}

/**
 * DynamicQuestionForm — Form soạn câu hỏi động cho đủ 7 dạng kèm Xem trước trực tiếp
 */
export default function DynamicQuestionForm({
  initialValue,
  subjectId,
  onSave,
  onCancel,
}) {
  const [form, setForm] = useState({ ...DEFAULT_FORM, ...initialValue, trueFalseMode: initialValue?.trueFalseStatements?.length ? "statements" : "simple" })
  const [showPreview, setShowPreview] = useState(true)
  const [saving, setSaving] = useState(false)
  const [previewAnswer, setPreviewAnswer] = useState({})
  const [previewSelected, setPreviewSelected] = useState(null)

  const update = (patch) => setForm((prev) => ({ ...prev, ...patch }))

  const previewQuestion = useMemo(
    () => ({
      ...form,
      matchingLeftItems: form.matchingPairs.map((p) => p.left).filter(Boolean),
      matchingRightItems: form.matchingPairs.map((p) => p.right).filter(Boolean),
      trueFalseStatements:
        form.type === 'true_false' && form.trueFalseMode === 'statements'
          ? form.trueFalseStatements
          : [],
      orderingItems: form.orderingItems.filter(Boolean),
    }),
    [form]
  )

  const buildPayload = () => {
    const base = {
      type: form.type,
      subject: subjectId || form.subject,
      chapter: form.chapter.trim(),
      difficulty: form.difficulty,
      content: form.content.trim(),
      points: Number(form.points) || 1,
      explanation: form.explanation.trim(),
    }

    if (form.type === 'single_choice') {
      return {
        ...base,
        options: form.options.map((o) => o.trim()).filter(Boolean),
        correctIndex: Number(form.correctIndex) || 0,
      }
    }
    if (form.type === 'multiple_choice') {
      return {
        ...base,
        options: form.options.map((o) => o.trim()).filter(Boolean),
        correctIndices: form.correctIndices,
      }
    }
    if (form.type === 'true_false') {
      if (form.trueFalseMode === 'statements') {
        return {
          ...base,
          trueFalseStatements: form.trueFalseStatements.filter((s) =>
            s.text.trim()
          ),
        }
      }
      return { ...base, trueFalseAnswer: Boolean(form.trueFalseAnswer) }
    }
    if (form.type === 'short_answer') {
      return {
        ...base,
        shortAnswers: form.shortAnswers.map((s) => s.trim()).filter(Boolean),
      }
    }
    if (form.type === 'essay') {
      return { ...base, sampleAnswer: form.sampleAnswer.trim() }
    }
    if (form.type === 'matching') {
      return {
        ...base,
        matchingPairs: form.matchingPairs.filter(
          (p) => p.left.trim() && p.right.trim()
        ),
      }
    }
    if (form.type === 'ordering') {
      return {
        ...base,
        orderingItems: form.orderingItems.map((i) => i.trim()).filter(Boolean),
      }
    }
    return base
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!onSave) return
    setSaving(true)
    try {
      await onSave(buildPayload())
    } finally {
      setSaving(false)
    }
  }

  const moveOrdering = (idx, dir) => {
    const target = idx + dir
    if (target < 0 || target >= form.orderingItems.length) return
    const next = [...form.orderingItems]
    const [item] = next.splice(idx, 1)
    next.splice(target, 0, item)
    update({ orderingItems: next })
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="grid grid-cols-1 lg:grid-cols-2 gap-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm"
    >
      {/* Cột trái: Form soạn thảo */}
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="flex flex-col gap-1 text-sm sm:col-span-2">
            <span className="font-medium text-gray-700">Dạng câu hỏi</span>
            <select
              value={form.type}
              onChange={(e) => {
                update({ type: e.target.value })
                setPreviewAnswer({})
                setPreviewSelected(null)
              }}
              className="rounded-lg border border-gray-300 px-3 py-2"
            >
              {QUESTION_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-gray-700">Điểm</span>
            <input
              type="number"
              step="any"
              min="0.1"
              value={form.points}
              onChange={(e) => update({ points: e.target.value })}
              className="rounded-lg border border-gray-300 px-3 py-2"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-gray-700">Chương</span>
            <input
              type="text"
              required
              value={form.chapter}
              onChange={(e) => update({ chapter: e.target.value })}
              placeholder="VD: Chương 1 - Hàm số"
              className="rounded-lg border border-gray-300 px-3 py-2"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-gray-700">Độ khó</span>
            <select
              value={form.difficulty}
              onChange={(e) => update({ difficulty: e.target.value })}
              className="rounded-lg border border-gray-300 px-3 py-2"
            >
              {DIFFICULTIES.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-gray-700">Nội dung câu hỏi</span>
          <textarea
            rows={3}
            required
            value={form.content}
            onChange={(e) => update({ content: e.target.value })}
            placeholder="Nhập đề bài câu hỏi..."
            className="rounded-lg border border-gray-300 px-3 py-2"
          />
        </label>

        {/* Phương án cho single_choice / multiple_choice */}
        {(form.type === 'single_choice' || form.type === 'multiple_choice') && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-gray-700">
                Các phương án (đánh dấu đáp án đúng)
              </span>
              <button
                type="button"
                onClick={() => update({ options: [...form.options, ''] })}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-800"
              >
                <Plus className="w-3.5 h-3.5" /> Thêm phương án
              </button>
            </div>
            {form.options.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-2">
                {form.type === 'single_choice' ? (
                  <input
                    type="radio"
                    name="correctIndex"
                    checked={Number(form.correctIndex) === idx}
                    onChange={() => update({ correctIndex: idx })}
                  />
                ) : (
                  <input
                    type="checkbox"
                    checked={form.correctIndices.includes(idx)}
                    onChange={(e) => {
                      const next = e.target.checked
                        ? [...form.correctIndices, idx].sort((a, b) => a - b)
                        : form.correctIndices.filter((i) => i !== idx)
                      update({ correctIndices: next })
                    }}
                  />
                )}
                <input
                  type="text"
                  value={opt}
                  onChange={(e) => {
                    const next = [...form.options]
                    next[idx] = e.target.value
                    update({ options: next })
                  }}
                  placeholder={`Phương án ${String.fromCharCode(65 + idx)}`}
                  className="flex-1 rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
                />
                {form.options.length > 2 && (
                  <button
                    type="button"
                    onClick={() =>
                      update({
                        options: form.options.filter((_, i) => i !== idx),
                      })
                    }
                    className="p-1.5 text-red-500 hover:bg-red-50 rounded"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Đúng / Sai */}
        {form.type === 'true_false' && (
          <div className="flex flex-col gap-3">
            <div className="flex gap-3 text-sm">
              <label className="flex items-center gap-1.5">
                <input
                  type="radio"
                  checked={form.trueFalseMode === 'simple'}
                  onChange={() => update({ trueFalseMode: 'simple' })}
                />
                Câu đơn
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="radio"
                  checked={form.trueFalseMode === 'statements'}
                  onChange={() => update({ trueFalseMode: 'statements' })}
                />
                Chùm mệnh đề (chuẩn THPT mới)
              </label>
            </div>
            {form.trueFalseMode === 'simple' ? (
              <div className="flex gap-2">
                {[true, false].map((val) => (
                  <button
                    key={String(val)}
                    type="button"
                    onClick={() => update({ trueFalseAnswer: val })}
                    className={`flex-1 rounded-lg border py-2 text-sm font-medium ${
                      form.trueFalseAnswer === val
                        ? val
                          ? 'bg-green-50 border-green-500 text-green-800'
                          : 'bg-red-50 border-red-500 text-red-800'
                        : 'border-gray-300 text-gray-700'
                    }`}
                  >
                    {val ? 'Đúng' : 'Sai'}
                  </button>
                ))}
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {form.trueFalseStatements.map((s, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={s.text}
                      onChange={(e) => {
                        const next = [...form.trueFalseStatements]
                        next[idx] = { ...s, text: e.target.value }
                        update({ trueFalseStatements: next })
                      }}
                      placeholder={`Mệnh đề ${String.fromCharCode(97 + idx)})`}
                      className="flex-1 rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
                    />
                    <select
                      value={String(s.isTrue)}
                      onChange={(e) => {
                        const next = [...form.trueFalseStatements]
                        next[idx] = { ...s, isTrue: e.target.value === 'true' }
                        update({ trueFalseStatements: next })
                      }}
                      className="rounded-lg border border-gray-300 px-2 py-1.5 text-sm"
                    >
                      <option value="true">Đúng</option>
                      <option value="false">Sai</option>
                    </select>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    update({
                      trueFalseStatements: [
                        ...form.trueFalseStatements,
                        { text: '', isTrue: true },
                      ],
                    })
                  }
                  className="inline-flex w-fit items-center gap-1 text-xs font-medium text-blue-600"
                >
                  <Plus className="w-3.5 h-3.5" /> Thêm mệnh đề
                </button>
              </div>
            )}
          </div>
        )}

        {/* Trả lời ngắn */}
        {form.type === 'short_answer' && (
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-gray-700">
              Các đáp án chấp nhận (không phân biệt hoa/thường)
            </span>
            {form.shortAnswers.map((ans, idx) => (
              <div key={idx} className="flex gap-2">
                <input
                  type="text"
                  value={ans}
                  onChange={(e) => {
                    const next = [...form.shortAnswers]
                    next[idx] = e.target.value
                    update({ shortAnswers: next })
                  }}
                  placeholder={`Đáp án mẫu ${idx + 1}`}
                  className="flex-1 rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
                />
                {form.shortAnswers.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      update({
                        shortAnswers: form.shortAnswers.filter(
                          (_, i) => i !== idx
                        ),
                      })
                    }
                    className="p-1.5 text-red-500 hover:bg-red-50 rounded"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                update({ shortAnswers: [...form.shortAnswers, ''] })
              }
              className="inline-flex w-fit items-center gap-1 text-xs font-medium text-blue-600"
            >
              <Plus className="w-3.5 h-3.5" /> Thêm đáp án tương đương
            </button>
          </div>
        )}

        {/* Tự luận */}
        {form.type === 'essay' && (
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-gray-700">
              Đáp án mẫu / Rubric chấm điểm
            </span>
            <textarea
              rows={3}
              value={form.sampleAnswer}
              onChange={(e) => update({ sampleAnswer: e.target.value })}
              placeholder="Gợi ý ý chính để giáo viên chấm tay..."
              className="rounded-lg border border-gray-300 px-3 py-2"
            />
          </label>
        )}

        {/* Nối cặp */}
        {form.type === 'matching' && (
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-gray-700">
              Các cặp nối đúng
            </span>
            {form.matchingPairs.map((pair, idx) => (
              <div key={idx} className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={pair.left}
                  onChange={(e) => {
                    const next = [...form.matchingPairs]
                    next[idx] = { ...pair, left: e.target.value }
                    update({ matchingPairs: next })
                  }}
                  placeholder={`Vế trái ${idx + 1}`}
                  className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
                />
                <input
                  type="text"
                  value={pair.right}
                  onChange={(e) => {
                    const next = [...form.matchingPairs]
                    next[idx] = { ...pair, right: e.target.value }
                    update({ matchingPairs: next })
                  }}
                  placeholder={`Vế phải ${idx + 1}`}
                  className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
                />
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                update({
                  matchingPairs: [
                    ...form.matchingPairs,
                    { left: '', right: '' },
                  ],
                })
              }
              className="inline-flex w-fit items-center gap-1 text-xs font-medium text-blue-600"
            >
              <Plus className="w-3.5 h-3.5" /> Thêm cặp
            </button>
          </div>
        )}

        {/* Sắp xếp thứ tự */}
        {form.type === 'ordering' && (
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-gray-700">
              Nhập các mục theo thứ tự đúng
            </span>
            {form.orderingItems.map((item, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <span className="text-xs font-semibold text-gray-500 w-5">
                  {idx + 1}.
                </span>
                <input
                  type="text"
                  value={item}
                  onChange={(e) => {
                    const next = [...form.orderingItems]
                    next[idx] = e.target.value
                    update({ orderingItems: next })
                  }}
                  placeholder={`Bước ${idx + 1}`}
                  className="flex-1 rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
                />
                <button
                  type="button"
                  onClick={() => moveOrdering(idx, -1)}
                  className="p-1 rounded border border-gray-200 hover:bg-gray-100"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => moveOrdering(idx, 1)}
                  className="p-1 rounded border border-gray-200 hover:bg-gray-100"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                update({ orderingItems: [...form.orderingItems, ''] })
              }
              className="inline-flex w-fit items-center gap-1 text-xs font-medium text-blue-600"
            >
              <Plus className="w-3.5 h-3.5" /> Thêm mục
            </button>
          </div>
        )}

        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-gray-700">
            Lời giải thích (hiển thị sau khi nộp bài)
          </span>
          <textarea
            rows={2}
            value={form.explanation}
            onChange={(e) => update({ explanation: e.target.value })}
            placeholder="Giải thích chi tiết đáp án đúng..."
            className="rounded-lg border border-gray-300 px-3 py-2"
          />
        </label>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-gray-100">
          <button
            type="button"
            onClick={() => setShowPreview((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
          >
            <Eye className="w-4 h-4" />
            {showPreview ? 'Ẩn xem trước' : 'Xem trước'}
          </button>
          <button
            type="button"
            onClick={() => update({ content: `${form.content} (bản sao)` })}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
          >
            <Copy className="w-4 h-4" /> Nhân bản
          </button>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
            >
              Huỷ
            </button>
          )}
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Đang lưu...' : 'Lưu câu hỏi'}
          </button>
        </div>
      </div>

      {/* Cột phải: Xem trước trực tiếp như học sinh */}
      {showPreview && (
        <div className="rounded-xl border border-dashed border-blue-200 bg-blue-50/30 p-5 flex flex-col gap-3">
          <div className="text-xs font-semibold uppercase tracking-wide text-blue-700">
            Xem trước giao diện học sinh
          </div>
          <ExamQuestion
            question={previewQuestion}
            questionIndex={0}
            totalQuestions={1}
            selectedOption={previewSelected}
            onSelect={setPreviewSelected}
            answer={previewAnswer}
            onAnswerChange={setPreviewAnswer}
          />
        </div>
      )}
    </form>
  )
}
