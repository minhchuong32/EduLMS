const labels = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']
const typeNames = {
  single_choice: 'Chọn một', multiple_choice: 'Chọn nhiều', true_false: 'Đúng / Sai',
  short_answer: 'Trả lời ngắn', essay: 'Tự luận', matching: 'Nối cặp', ordering: 'Sắp xếp',
}
const truth = value => value === true ? 'Đúng' : value === false ? 'Sai' : 'Chưa trả lời'
const option = (q, i) => Number.isInteger(i) ? `${labels[i] || i + 1}. ${q.options?.[i] || ''}` : 'Chưa trả lời'
const pairs = list => (list || []).map(p => `${p.left} → ${p.right}`).join('\n') || 'Chưa trả lời'

export default function GradingAnswerDetails({ answer }) {
  const q = answer.question || {}
  const type = q.type || 'single_choice'
  let student = 'Chưa trả lời'
  let expected = ''
  if (type === 'single_choice') {
    student = option(q, answer.selectedOption)
    expected = option(q, q.correctIndex)
  } else if (type === 'multiple_choice') {
    student = (answer.selectedOptions || []).map(i => option(q, i)).join('\n') || student
    expected = (q.correctIndices || []).map(i => option(q, i)).join('\n')
  } else if (type === 'true_false') {
    if (q.trueFalseStatements?.length) {
      student = q.trueFalseStatements.map((s, i) => `${s.text} — ${truth(answer.trueFalseAnswers?.[i])}`).join('\n')
      expected = q.trueFalseStatements.map(s => `${s.text} — ${truth(s.isTrue)}`).join('\n')
    } else {
      student = truth(answer.trueFalseAnswer)
      expected = truth(q.trueFalseAnswer)
    }
  } else if (type === 'matching') {
    student = pairs(answer.matchingAnswers)
    expected = pairs(q.matchingPairs)
  } else if (type === 'ordering') {
    student = answer.orderingAnswers?.join(' → ') || student
    expected = q.orderingItems?.join(' → ') || ''
  } else {
    student = answer.textAnswer || student
    expected = type === 'essay' ? q.sampleAnswer : q.shortAnswers?.join(' / ')
  }
  return <div className="space-y-3 text-sm">
    <span className="inline-block rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">{typeNames[type] || 'Câu hỏi'}</span>
    <div className="rounded-lg bg-slate-50 p-3">
      <p className="font-semibold text-slate-700 mb-1">Bài làm học sinh</p>
      <p className="whitespace-pre-wrap text-slate-900">{student}</p>
    </div>
    <details className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3">
      <summary className="cursor-pointer font-semibold text-emerald-800">Đáp án và gợi ý chấm</summary>
      <p className="mt-2 whitespace-pre-wrap text-slate-800">{expected || 'Chưa có đáp án mẫu'}</p>
      {q.explanation && <p className="mt-2 whitespace-pre-wrap text-slate-700">Giải thích: {q.explanation}</p>}
    </details>
  </div>
}
