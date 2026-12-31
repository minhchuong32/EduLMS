/**
 * ExamQuestion — Hiển thị một câu hỏi thuộc nhiều dạng khác nhau để học sinh trả lời
 * Hỗ trợ: single_choice, multiple_choice, true_false, short_answer, essay, matching, ordering
 */
const OPTION_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']

const TYPE_LABELS = {
  single_choice: 'Chọn 1 đáp án',
  multiple_choice: 'Chọn nhiều đáp án',
  true_false: 'Đúng / Sai',
  short_answer: 'Trả lời ngắn',
  essay: 'Tự luận',
  matching: 'Nối cặp',
  ordering: 'Sắp xếp thứ tự',
}

export default function ExamQuestion({
  question,
  questionIndex,
  totalQuestions,
  selectedOption,
  onSelect,
  answer = {},
  onAnswerChange,
}) {
  if (!question) return null

  const type = question.type || 'single_choice'

  const updateAnswer = (patch) => {
    if (typeof onAnswerChange === 'function') {
      onAnswerChange({ ...answer, ...patch })
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Tiêu đề câu hỏi */}
      <div className="flex items-start gap-3">
        <span className="shrink-0 text-sm font-semibold text-gray-500 mt-0.5">
          Câu {questionIndex + 1}/{totalQuestions}
        </span>
        <div className="flex-1 flex flex-col gap-1.5">
          {type !== 'single_choice' && (
            <span className="inline-flex w-fit items-center rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
              {TYPE_LABELS[type] || type}
            </span>
          )}
          <p className="text-base font-medium text-gray-900 leading-relaxed whitespace-pre-wrap">
            {question.content}
          </p>
        </div>
      </div>

      {/* 1. Chọn 1 đáp án (mặc định) */}
      {type === 'single_choice' && (
        <div className="flex flex-col gap-3">
          {(question.options || []).map((opt, idx) => {
            const isSelected = selectedOption === idx
            return (
              <button
                key={idx}
                type="button"
                onClick={() => onSelect && onSelect(idx)}
                className={[
                  'flex items-start gap-3 w-full text-left px-4 py-3 rounded-lg border-2 transition-all',
                  isSelected
                    ? 'border-blue-500 bg-blue-50 text-blue-900'
                    : 'border-gray-200 bg-white text-gray-700 hover:border-blue-300 hover:bg-blue-50/40',
                ].join(' ')}
              >
                <span
                  className={[
                    'shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-sm font-bold',
                    isSelected
                      ? 'bg-blue-500 text-white'
                      : 'bg-gray-100 text-gray-600',
                  ].join(' ')}
                >
                  {OPTION_LABELS[idx] ?? idx + 1}
                </span>
                <span className="pt-0.5 leading-relaxed">
                  {typeof opt === 'string' ? opt : opt.text ?? opt.content ?? ''}
                </span>
              </button>
            )
          })}
        </div>
      )}

      {/* 2. Chọn nhiều đáp án */}
      {type === 'multiple_choice' && (
        <div className="flex flex-col gap-3">
          {(question.options || []).map((opt, idx) => {
            const current = Array.isArray(answer.selectedOptions)
              ? answer.selectedOptions
              : []
            const isSelected = current.includes(idx)
            const toggle = () => {
              const next = isSelected
                ? current.filter((i) => i !== idx)
                : [...current, idx].sort((a, b) => a - b)
              updateAnswer({ selectedOptions: next })
            }
            return (
              <button
                key={idx}
                type="button"
                onClick={toggle}
                className={[
                  'flex items-start gap-3 w-full text-left px-4 py-3 rounded-lg border-2 transition-all',
                  isSelected
                    ? 'border-indigo-500 bg-indigo-50 text-indigo-900'
                    : 'border-gray-200 bg-white text-gray-700 hover:border-indigo-300 hover:bg-indigo-50/40',
                ].join(' ')}
              >
                <span
                  className={[
                    'shrink-0 w-7 h-7 rounded-md flex items-center justify-center text-sm font-bold border',
                    isSelected
                      ? 'bg-indigo-500 border-indigo-500 text-white'
                      : 'bg-white border-gray-300 text-gray-600',
                  ].join(' ')}
                >
                  {isSelected ? '✓' : OPTION_LABELS[idx] ?? idx + 1}
                </span>
                <span className="pt-0.5 leading-relaxed">
                  {typeof opt === 'string' ? opt : opt.text ?? opt.content ?? ''}
                </span>
              </button>
            )
          })}
        </div>
      )}

      {/* 3. Đúng / Sai (đơn hoặc chùm mệnh đề) */}
      {type === 'true_false' && (
        <div className="flex flex-col gap-3">
          {Array.isArray(question.trueFalseStatements) &&
          question.trueFalseStatements.length > 0 ? (
            question.trueFalseStatements.map((stmt, idx) => {
              const arr = Array.isArray(answer.trueFalseAnswers)
                ? [...answer.trueFalseAnswers]
                : []
              const val = arr[idx]
              const setVal = (boolVal) => {
                arr[idx] = boolVal
                updateAnswer({ trueFalseAnswers: arr })
              }
              return (
                <div
                  key={idx}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-gray-200 p-4 bg-white"
                >
                  <span className="text-gray-800 leading-relaxed">
                    <strong>{OPTION_LABELS[idx]?.toLowerCase() ?? idx + 1})</strong>{' '}
                    {stmt.text}
                  </span>
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => setVal(true)}
                      className={`px-3 py-1.5 rounded-md text-sm font-medium border ${
                        val === true
                          ? 'bg-green-600 text-white border-green-600'
                          : 'bg-white text-gray-700 border-gray-300 hover:bg-green-50'
                      }`}
                    >
                      Đúng
                    </button>
                    <button
                      type="button"
                      onClick={() => setVal(false)}
                      className={`px-3 py-1.5 rounded-md text-sm font-medium border ${
                        val === false
                          ? 'bg-red-600 text-white border-red-600'
                          : 'bg-white text-gray-700 border-gray-300 hover:bg-red-50'
                      }`}
                    >
                      Sai
                    </button>
                  </div>
                </div>
              )
            })
          ) : (
            <div className="flex gap-3">
              {[true, false].map((boolVal) => {
                const isSelected = answer.trueFalseAnswer === boolVal
                return (
                  <button
                    key={String(boolVal)}
                    type="button"
                    onClick={() => updateAnswer({ trueFalseAnswer: boolVal })}
                    className={`flex-1 px-4 py-3 rounded-lg border-2 font-medium transition-all ${
                      isSelected
                        ? boolVal
                          ? 'border-green-500 bg-green-50 text-green-900'
                          : 'border-red-500 bg-red-50 text-red-900'
                        : 'border-gray-200 bg-white text-gray-700 hover:border-gray-300'
                    }`}
                  >
                    {boolVal ? 'Đúng' : 'Sai'}
                  </button>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* 4. Trả lời ngắn / Điền khuyết */}
      {type === 'short_answer' && (
        <input
          type="text"
          value={answer.textAnswer || ''}
          onChange={(e) => updateAnswer({ textAnswer: e.target.value })}
          placeholder="Nhập câu trả lời ngắn của bạn..."
          className="w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
        />
      )}

      {/* 5. Tự luận trực tiếp */}
      {type === 'essay' && (
        <textarea
          rows={6}
          value={answer.textAnswer || ''}
          onChange={(e) => updateAnswer({ textAnswer: e.target.value })}
          placeholder="Nhập bài làm tự luận trực tiếp tại đây..."
          className="w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100 resize-y"
        />
      )}

      {/* 6. Nối cặp */}
      {type === 'matching' && (
        <div className="flex flex-col gap-3">
          {(question.matchingLeftItems || []).map((leftText, idx) => {
            const currentPairs = Array.isArray(answer.matchingAnswers)
              ? [...answer.matchingAnswers]
              : []
            const selectedRight =
              currentPairs.find((p) => p.left === leftText)?.right || ''
            const handleMatch = (rightVal) => {
              const filtered = currentPairs.filter((p) => p.left !== leftText)
              if (rightVal) filtered.push({ left: leftText, right: rightVal })
              updateAnswer({ matchingAnswers: filtered })
            }
            return (
              <div
                key={idx}
                className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center rounded-lg border border-gray-200 p-3 bg-white"
              >
                <span className="text-gray-800 font-medium">{leftText}</span>
                <select
                  value={selectedRight}
                  onChange={(e) => handleMatch(e.target.value)}
                  className="rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-800 focus:border-blue-500 focus:outline-none"
                >
                  <option value="">-- Chọn vế nối --</option>
                  {(question.matchingRightItems || []).map((rightText, rIdx) => (
                    <option key={rIdx} value={rightText}>
                      {rightText}
                    </option>
                  ))}
                </select>
              </div>
            )
          })}
        </div>
      )}

      {/* 7. Sắp xếp thứ tự */}
      {type === 'ordering' && (
        <div className="flex flex-col gap-2">
          <p className="text-xs text-gray-500">
            Sử dụng nút mũi tên để sắp xếp các mục theo đúng thứ tự.
          </p>
          {(() => {
            const items =
              Array.isArray(answer.orderingAnswers) &&
              answer.orderingAnswers.length > 0
                ? answer.orderingAnswers
                : question.orderingItems || []
            const move = (from, to) => {
              if (to < 0 || to >= items.length) return
              const next = [...items]
              const [moved] = next.splice(from, 1)
              next.splice(to, 0, moved)
              updateAnswer({ orderingAnswers: next })
            }
            return items.map((item, idx) => (
              <div
                key={`${item}-${idx}`}
                className="flex items-center justify-between gap-3 rounded-lg border border-gray-200 bg-white px-4 py-2.5"
              >
                <span className="text-gray-800">
                  <strong className="mr-2 text-gray-500">{idx + 1}.</strong>
                  {item}
                </span>
                <div className="flex gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => move(idx, idx - 1)}
                    className="px-2 py-1 text-xs rounded border border-gray-300 hover:bg-gray-100 disabled:opacity-40"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    disabled={idx === items.length - 1}
                    onClick={() => move(idx, idx + 1)}
                    className="px-2 py-1 text-xs rounded border border-gray-300 hover:bg-gray-100 disabled:opacity-40"
                  >
                    ↓
                  </button>
                </div>
              </div>
            ))
          })()}
        </div>
      )}
    </div>
  )
}
