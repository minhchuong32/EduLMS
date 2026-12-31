import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import examApi from '@/api/examApi'
import GradingAnswerDetails from './GradingAnswerDetails'

export default function ExamAttemptGradingPage() {
  const { examId, attemptId } = useParams()
  const navigate = useNavigate()
  const [attempt, setAttempt] = useState(null)
  const [rows, setRows] = useState([])
  const [reason, setReason] = useState('')
  const [message, setMessage] = useState('')
  const [response, setResponse] = useState('')
  const [busy, setBusy] = useState(false)
  const apply = data => {
    setAttempt(data)
    setRows((data.answers || []).map((a, index) => {
      const proposal = data.appeal?.proposedScores?.find(p => p.index === index)
      return { points: proposal?.points ?? a.earnedPoints ?? '', feedback: proposal?.feedback ?? a.teacherFeedback ?? '' }
    }))
  }
  useEffect(() => {
    let active = true
    examApi.getAttempt(examId, attemptId).then(r => { if (active) apply(r.data) })
      .catch(e => { if (active) setMessage(e.message || 'Không tải được bài thi.') })
    return () => { active = false }
  }, [examId, attemptId])
  const update = (i, patch) => setRows(prev => prev.map((r, n) => n === i ? { ...r, ...patch } : r))
  const save = async e => {
    e.preventDefault()
    setBusy(true)
    try {
      const scores = rows.flatMap((r, index) => r.points === '' ? [] : [{ index, points: Number(r.points), feedback: r.feedback }])
      const res = await examApi.gradeAttempt(examId, attemptId, { scores, reason })
      apply(res.data)
      setReason('')
      setMessage('Đã lưu điểm hoặc đề xuất phúc khảo.')
    } catch (err) { setMessage(err.message || 'Không lưu được điểm.') }
    finally { setBusy(false) }
  }
  const resolve = async rejected => {
    try {
      await examApi.resolveAppeal(examId, attemptId, { response, rejected })
      apply((await examApi.getAttempt(examId, attemptId)).data)
      setMessage('Đã cập nhật phúc khảo.')
    } catch (err) { setMessage(err.message || 'Không xử lý được phúc khảo.') }
  }
  return <main className="max-w-4xl mx-auto p-6 space-y-4">
    <div className="flex items-center justify-between gap-3">
      <h1 className="text-2xl font-bold text-slate-800">Chấm bài thi</h1>
      <button type="button" onClick={() => navigate(-1)}
        className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
        Quay lại
      </button>
    </div>
    {message && <p role="status">{message}</p>}
    {attempt && <>
      <div className="rounded-xl bg-white border p-4">
        <p className="font-semibold">{attempt.student?.fullName || 'Học sinh'}</p>
        <p className="text-sm text-slate-600">Điểm {attempt.score}/{attempt.scoreWeight} · {attempt.status === 'pending_grading' ? 'Chờ chấm tự luận' : 'Đã chấm'}</p>
      </div>
      <form onSubmit={save} className="space-y-4">
        {attempt.answers.map((a, i) => <section key={i} className="bg-white border rounded-xl p-4 space-y-2">
          <h2 className="font-bold whitespace-pre-wrap text-slate-900">Câu {i + 1} · {a.question?.content || 'Câu hỏi'}</h2>
          <GradingAnswerDetails answer={a} />
          <label>Điểm tối đa {a.maxPoints} · Điểm chấm
            <input type="number" min="0" max={a.maxPoints} step="any" value={rows[i]?.points ?? ''}
              onChange={e => update(i, { points: e.target.value })} className="border rounded p-2 ml-2 w-24" />
          </label>
          <input value={rows[i]?.feedback || ''} onChange={e => update(i, { feedback: e.target.value })}
            placeholder="Nhận xét câu hỏi (không bắt buộc)" className="border rounded p-2 w-full" />
        </section>)}
        <textarea value={reason} onChange={e => setReason(e.target.value)} placeholder="Lý do chấm hoặc điều chỉnh (không bắt buộc)"
          className="border rounded p-3 w-full" />
        <button disabled={busy} className="bg-blue-600 text-white rounded px-4 py-2">Lưu điểm</button>
      </form>
      {attempt.appeal?.status !== 'none' && <section className="bg-amber-50 p-4 rounded space-y-2">
        <h2 className="font-bold">Phúc khảo · {attempt.appeal?.status}</h2>
        <p>{attempt.appeal?.reason}</p><p>{attempt.appeal?.response}</p>
        {attempt.appeal?.proposalReason && <p>Đề xuất điều chỉnh · {attempt.appeal.proposalReason}</p>}
        {['pending', 'reviewing'].includes(attempt.appeal?.status) && <>
          <textarea value={response} onChange={e => setResponse(e.target.value)} placeholder="Kết quả phúc khảo" className="border p-2 w-full" />
          <button onClick={() => resolve(false)}>Hoàn tất</button> · <button onClick={() => resolve(true)}>Từ chối</button>
        </>}
      </section>}
      <details><summary>Lịch sử chấm</summary>{attempt.gradingHistory?.map((h, i) =>
        <p key={i}>{new Date(h.at).toLocaleString()} · {h.previousScore} → {h.score} · {h.reason}</p>)}</details>
    </>}
  </main>
}
