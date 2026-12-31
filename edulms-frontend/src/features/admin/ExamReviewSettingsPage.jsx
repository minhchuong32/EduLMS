import { useEffect, useState } from 'react'
import examApi from '@/api/examApi'

export default function ExamReviewSettingsPage() {
  const [policy, setPolicy] = useState({ enabled: true, days: 7, requireAdminApproval: true })
  const [appeals, setAppeals] = useState([])
  const [message, setMessage] = useState('')
  useEffect(() => {
    examApi.getReviewPolicy().then(r => setPolicy(r.data)).catch(() => setMessage('Không tải được cấu hình.'))
    examApi.getAppeals().then(r => setAppeals(r.data)).catch(() => setMessage('Không tải được phúc khảo.'))
  }, [])
  const save = async e => {
    e.preventDefault()
    try {
      await examApi.saveReviewPolicy({ enabled: policy.enabled, days: Number(policy.days), requireAdminApproval: policy.requireAdminApproval })
      setMessage('Đã lưu cấu hình.')
    } catch (err) { setMessage(err.message || 'Không lưu được cấu hình.') }
  }
  return <main className="p-6 space-y-5 max-w-3xl mx-auto">
    <h1 className="text-2xl font-bold">Chấm thi và phúc khảo</h1>
    {message && <p role="status">{message}</p>}
    <form onSubmit={save} className="space-y-3 bg-white border rounded-xl p-4">
      <label className="block"><input type="checkbox" checked={policy.enabled} onChange={e => setPolicy({ ...policy, enabled: e.target.checked })} /> Cho phép phúc khảo</label>
      <label className="block">Thời hạn (ngày) <input className="border rounded p-2" type="number" min="1" max="90" required value={policy.days} onChange={e => setPolicy({ ...policy, days: e.target.value })} /></label>
      <label className="block"><input type="checkbox" checked={policy.requireAdminApproval} onChange={e => setPolicy({ ...policy, requireAdminApproval: e.target.checked })} /> Admin phê duyệt kết quả phúc khảo</label>
      <button className="bg-blue-600 text-white rounded px-4 py-2">Lưu cấu hình</button>
    </form>
    <h2 className="font-bold">Yêu cầu đang chờ</h2>
    {appeals.length === 0 && <p>Chưa có yêu cầu.</p>}
    {appeals.map(a => <a key={a._id} className="block border rounded p-3 text-blue-700" href={`/admin/exams/${a.exam?._id}/grade/${a._id}`}>
      {a.student?.fullName} · {a.exam?.title} · {a.appeal?.reason}
    </a>)}
  </main>
}
