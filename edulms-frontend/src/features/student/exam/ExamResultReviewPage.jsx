import { useState, useEffect } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import { AlertCircle, ArrowLeft } from 'lucide-react'
import examApi from '../../../api/examApi'
import ExamResultReview from './ExamResultReview'

export default function ExamResultReviewPage() {
  const { examId } = useParams()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const selectedAttempt = params.get('attemptId')
  const [attempts, setAttempts] = useState([])

  const [attempt, setAttempt] = useState(null)
  const [exam, setExam] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [reason, setReason] = useState('')
  const [appealMessage, setAppealMessage] = useState('')
  const submitAppeal = async e => {
    e.preventDefault()
    try {
      await examApi.requestAppeal(examId, attempt._id, reason)
      setAttempt(prev => ({ ...prev, appeal: { status: 'pending', reason } }))
      setAppealMessage('Đã gửi yêu cầu phúc khảo.')
    } catch (err) { setAppealMessage(err.message || 'Không gửi được yêu cầu.') }
  }

  useEffect(() => {
    if (!examId) return
    let isMounted = true

    const fetchResult = async () => {
      try {
        // Gọi song song hoặc lấy kết quả bài làm chi tiết
        const res = await examApi.getExamResult(examId, selectedAttempt ? { attemptId: selectedAttempt } : undefined)
        if (!isMounted) return

        const attemptData = res?.data?.data || res?.data
        setAttempt(attemptData)

        // Nếu attempt có chứa thông tin exam populate sẵn
        if (attemptData?.exam) {
          setExam(attemptData.exam)
        }
      } catch (err) {
        if (!isMounted) return
        const msg =
          err?.response?.data?.message ||
          'Không thể tải kết quả bài làm. Có thể bạn chưa nộp bài hoặc đề thi chưa kết thúc.'
        setError(msg)
      } finally {
        if (isMounted) setLoading(false)
      }
    }

    fetchResult()

    return () => {
      isMounted = false
    }
  }, [examId, selectedAttempt])

  useEffect(() => {
    let active = true
    examApi.getMyAttempts(examId).then(r => { if (active) setAttempts(r.data || []) }).catch(() => {})
    return () => { active = false }
  }, [examId])

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3 text-gray-500">
        <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
        <p className="text-sm font-medium">Đang tải kết quả bài làm…</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="max-w-xl mx-auto my-12 p-6 bg-white rounded-2xl border border-red-200 shadow-sm flex flex-col items-center text-center gap-4">
        <div className="w-12 h-12 rounded-full bg-red-50 text-red-600 flex items-center justify-center">
          <AlertCircle className="w-6 h-6" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-gray-900">Không thể xem kết quả</h2>
          <p className="text-sm text-gray-600 mt-1">{error}</p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/student/exams')}
          className="inline-flex items-center gap-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 font-semibold text-sm rounded-xl transition-all"
        >
          <ArrowLeft className="w-4 h-4" />
          Quay lại danh sách bài kiểm tra
        </button>
      </div>
    )
  }

  return (
    <>
    <ExamResultReview
      attempt={attempt}
      exam={exam}
      onBack={() => navigate('/student/exams')}
      backButtonLabel="Quay lại lớp học"
    />
    <section className="max-w-4xl mx-auto p-4 space-y-3">
      {attempts.length > 1 && <label className="block">Lượt thi
        <select className="border rounded p-2 ml-2" value={attempt?._id || ''}
          onChange={e => navigate(`/student/exams/${examId}/result?attemptId=${e.target.value}`)}>
          {attempts.map((a, i) => <option key={a._id} value={a._id}>Lượt {attempts.length - i} · {a.score}/{a.scoreWeight}</option>)}
        </select>
      </label>}
      {attempt?.status === 'completed' && (!attempt.appeal?.status || attempt.appeal.status === 'none') && (
        <form onSubmit={submitAppeal} className="space-y-2">
          <textarea required maxLength={2000} value={reason} onChange={e => setReason(e.target.value)}
            placeholder="Lý do đề nghị phúc khảo" className="border rounded p-3 w-full" />
          <button className="bg-blue-600 text-white rounded px-4 py-2">Gửi phúc khảo</button>
        </form>
      )}
      {attempt?.appeal?.status && attempt.appeal.status !== 'none' && <p>Phúc khảo: {attempt.appeal.status} · {attempt.appeal.response}</p>}
      {appealMessage && <p role="status">{appealMessage}</p>}
    </section>
    </>
  )
}
