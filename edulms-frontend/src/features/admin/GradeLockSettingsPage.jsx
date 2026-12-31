import { useEffect, useState } from 'react'
import { History, Lock, Unlock, X } from 'lucide-react'
import gradeLockApi from '../../api/gradeLockApi'
import academicApi from '../../api/academicApi'

const SEMESTERS = ['HK1', 'HK2', 'CaNam']
const GRADE_LEVELS = [10, 11, 12]
const currentAcademicYear = () => {
  const now = new Date()
  const start = now.getFullYear() - (now.getMonth() < 8 ? 1 : 0)
  return `${start}-${start + 1}`
}
const localDateTime = (value) => {
  if (!value) return ''
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
const SCOPES = [
  { value: 'school', label: 'Cả trường' },
  { value: 'grade', label: 'Theo Khối' },
  { value: 'class', label: 'Theo Lớp' },
]
const GRADE_TYPES = [
  { value: 'all', label: 'Tất cả loại điểm' },
  { value: 'oral', label: 'Điểm miệng' },
  { value: '15min', label: 'Kiểm tra 15 phút' },
  { value: 'regular', label: 'Đánh giá thường xuyên' },
  { value: '45min', label: 'Kiểm tra 1 tiết (45p)' },
  { value: 'midterm', label: 'Thi giữa kỳ' },
  { value: 'final', label: 'Thi cuối kỳ' },
]

export default function GradeLockSettingsPage() {
  const [locks, setLocks] = useState([])
  const [classes, setClasses] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [filterScope, setFilterScope] = useState('')
  const [filterYear, setFilterYear] = useState('')
  const [filterSemester, setFilterSemester] = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [historyModal, setHistoryModal] = useState(null)
  const [form, setForm] = useState({
    academicYear: currentAcademicYear(),
    scope: 'school',
    gradeLevel: 10,
    classId: '',
    semester: 'HK1',
    gradeType: 'all',
    isLocked: false,
    lockAt: '',
    unlockAt: '',
    note: '',
  })

  const fetchLocks = async () => {
    setLoading(true)
    try {
      const res = await gradeLockApi.getGradeLocks(
        filterScope ? { scope: filterScope } : undefined
      )
      const list = Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res?.data?.data)
          ? res.data.data
          : []
      setLocks(list)
    } catch {
      setMessage('Không thể tải danh sách cấu hình khóa điểm.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    academicApi
      .getClasses?.()
      .then((res) => {
        const raw =
          res?.classes ||
          res?.data?.classes ||
          (Array.isArray(res?.data) ? res.data : []) ||
          []
        const list = Array.isArray(raw) ? raw : []
        setClasses(list)
        if (list.length > 0 && !form.classId) {
          setForm((prev) => ({ ...prev, classId: list[0]._id }))
        }
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchLocks()
    const timer = setInterval(fetchLocks, 30000)
    return () => clearInterval(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterScope])

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (form.scope === 'school' && (form.isLocked || form.lockAt) &&
      !window.confirm(`Áp dụng khóa điểm toàn trường cho ${form.academicYear}, ${form.semester}?`)) return
    setSaving(true)
    setMessage('')
    try {
      await gradeLockApi.upsertGradeLock({
        ...form,
        gradeLevel: form.scope === 'grade' ? Number(form.gradeLevel) : null,
        classId: form.scope === 'class' ? form.classId : null,
        lockAt: form.lockAt ? new Date(form.lockAt).toISOString() : null,
        unlockAt: form.unlockAt ? new Date(form.unlockAt).toISOString() : null,
      })
      setMessage('Đã lưu cấu hình khóa nhập điểm thành công.')
      setForm((prev) => ({ ...prev, _id: undefined }))
      await fetchLocks()
    } catch (err) {
      setMessage(
        err?.response?.data?.message || 'Lỗi khi lưu cấu hình khóa nhập điểm.'
      )
    } finally {
      setSaving(false)
    }
  }

  const handleQuickToggle = async (lock) => {
    try {
      await gradeLockApi.upsertGradeLock({
        _id: lock._id,
        academicYear: lock.academicYear || null,
        scope: lock.scope || 'school',
        gradeLevel: lock.gradeLevel || null,
        classId: lock.classId?._id || lock.classId || null,
        semester: lock.semester,
        gradeType: lock.gradeType,
        isLocked: lock.effectiveStatus !== 'locked',
        lockAt: null,
        unlockAt: null,
        note: lock.note || '',
      })
      setMessage(
        lock.effectiveStatus !== 'locked'
          ? 'Đã khóa nhập điểm thành công.'
          : 'Đã mở khóa nhập điểm thành công.'
      )
      await fetchLocks()
    } catch (err) {
      setMessage(err?.response?.data?.message || 'Không thể cập nhật trạng thái.')
    }
  }

  const labelForGradeType = (val) =>
    GRADE_TYPES.find((t) => t.value === val)?.label || val

  const renderScopeLabel = (lock) => {
    if (lock.scope === 'grade') return `Khối ${lock.gradeLevel}`
    if (lock.scope === 'class') return `Lớp ${lock.classId?.name || '—'}`
    return 'Cả trường'
  }
  const visibleLocks = locks.filter((lock) =>
    (!filterYear || (lock.academicYear || 'legacy') === filterYear) &&
    (!filterSemester || lock.semester === filterSemester) &&
    (!filterStatus || lock.effectiveStatus === filterStatus))

  return (
    <div className="max-w-5xl mx-auto p-6 flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">
          Quản lý khóa nhập điểm
        </h1>
        <p className="text-sm text-gray-600 mt-1">
          Thiết lập khóa/mở khóa nhập và đồng bộ điểm theo Cả trường, từng Khối
          hoặc từng Lớp kèm lịch sử thay đổi.
        </p>
      </div>

      {message && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
          {message}
        </div>
      )}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border bg-white p-4 text-sm">
          Đang khóa <strong className="ml-2 text-red-700">{locks.filter((l) => l.effectiveStatus === 'locked').length}</strong>
        </div>
        <div className="rounded-xl border bg-white p-4 text-sm">
          Chờ khóa <strong className="ml-2 text-amber-700">{locks.filter((l) => l.effectiveStatus === 'scheduled').length}</strong>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-gray-200 bg-white p-5 flex flex-col gap-4 shadow-sm"
      >
        {/* Chọn phạm vi dạng nút bấm trực quan */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-gray-700 mr-2">
            Phạm vi:
          </span>
          {SCOPES.map((s) => (
            <button
              key={s.value}
              type="button"
              onClick={() => setForm({ ...form, scope: s.value })}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-medium border transition-colors ${
                form.scope === s.value
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-gray-700">Năm học</span>
            <input required pattern="[0-9]{4}-[0-9]{4}" value={form.academicYear}
              onChange={(e) => setForm({ ...form, academicYear: e.target.value, classId: '' })}
              className="rounded-lg border border-gray-300 px-3 py-2" />
          </label>
          {form.scope === 'grade' && (
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-gray-700">Chọn Khối</span>
              <select
                value={form.gradeLevel}
                onChange={(e) =>
                  setForm({ ...form, gradeLevel: Number(e.target.value) })
                }
                className="rounded-lg border border-gray-300 px-3 py-2"
              >
                {GRADE_LEVELS.map((g) => (
                  <option key={g} value={g}>
                    Khối {g}
                  </option>
                ))}
              </select>
            </label>
          )}

          {form.scope === 'class' && (
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-gray-700">Chọn Lớp</span>
              <select
                required
                value={form.classId}
                onChange={(e) => setForm({ ...form, classId: e.target.value })}
                className="rounded-lg border border-gray-300 px-3 py-2"
              >
                <option value="">Chọn lớp</option>
                {classes.filter((c) => !c.academicYear || c.academicYear === form.academicYear).map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-gray-700">Học kỳ</span>
            <select
              value={form.semester}
              onChange={(e) => setForm({ ...form, semester: e.target.value })}
              className="rounded-lg border border-gray-300 px-3 py-2"
            >
              {SEMESTERS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-gray-700">Loại điểm</span>
            <select
              value={form.gradeType}
              onChange={(e) => setForm({ ...form, gradeType: e.target.value })}
              className="rounded-lg border border-gray-300 px-3 py-2"
            >
              {GRADE_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-gray-700">
              Thời điểm mở lại (tuỳ chọn)
            </span>
            <input
              type="datetime-local"
              value={form.unlockAt}
              onChange={(e) => setForm({ ...form, unlockAt: e.target.value })}
              className="rounded-lg border border-gray-300 px-3 py-2"
            />
          </label>

          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-gray-700">
              Thời điểm tự động khóa (tuỳ chọn)
            </span>
            <input
              type="datetime-local"
              value={form.lockAt}
              onChange={(e) => setForm({ ...form, lockAt: e.target.value })}
              className="rounded-lg border border-gray-300 px-3 py-2"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
          <label className="flex items-center gap-2 text-sm text-gray-800">
            <input
              type="checkbox"
              checked={form.isLocked}
              onChange={(e) => setForm({ ...form, isLocked: e.target.checked })}
              className="h-4 w-4 rounded border-gray-300 text-blue-600"
            />
            <span className="font-medium">Khóa nhập điểm ngay lập tức</span>
          </label>

          <input
            type="text"
            value={form.note}
            onChange={(e) => setForm({ ...form, note: e.target.value })}
            placeholder="Ghi chú (VD: Đã chốt sổ điểm HK1)"
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {saving ? 'Đang lưu...' : 'Lưu cấu hình'}
          </button>
        </div>
      </form>

      <div className="rounded-2xl border border-gray-200 bg-white overflow-hidden shadow-sm">
        <div className="px-5 py-3 border-b border-gray-200 flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-gray-800">
            Lịch sử khóa / mở nhập điểm
          </span>
          <div className="flex gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => setFilterScope('')}
              className={`px-3 py-1 rounded-full border ${
                filterScope === ''
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white text-gray-700 border-gray-300'
              }`}
            >
              Tất cả
            </button>
            {SCOPES.map((s) => (
              <button
                key={s.value}
                type="button"
                onClick={() => setFilterScope(s.value)}
                className={`px-3 py-1 rounded-full border ${
                  filterScope === s.value
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-gray-700 border-gray-300'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-2 px-5 py-3 text-sm">
          <select aria-label="Lọc năm học" value={filterYear} onChange={(e) => setFilterYear(e.target.value)} className="rounded-lg border px-2 py-1">
            <option value="">Mọi năm học</option>
            {[...new Set(locks.map((l) => l.academicYear || 'legacy'))].sort().map((year) =>
              <option key={year} value={year}>{year === 'legacy' ? 'Mọi năm (cũ)' : year}</option>)}
          </select>
          <select aria-label="Lọc học kỳ" value={filterSemester} onChange={(e) => setFilterSemester(e.target.value)} className="rounded-lg border px-2 py-1">
            <option value="">Mọi học kỳ</option>
            {SEMESTERS.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <select aria-label="Lọc trạng thái" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="rounded-lg border px-2 py-1">
            <option value="">Mọi trạng thái</option>
            <option value="locked">Đang khóa</option><option value="scheduled">Chờ khóa</option>
            <option value="open">Đang mở</option><option value="expired">Hết lịch</option>
          </select>
        </div>
        {loading ? (
          <div className="p-5 text-sm text-gray-500">Đang tải...</div>
        ) : visibleLocks.length === 0 ? (
          <div className="p-5 text-sm text-gray-500">
            Chưa có cấu hình khóa nhập điểm nào.
          </div>
        ) : (
          <table className="w-full text-sm text-left">
            <thead className="bg-gray-50 text-gray-600">
              <tr>
                <th className="px-4 py-2.5">Phạm vi</th>
                <th className="px-4 py-2.5">Năm học / Học kỳ</th>
                <th className="px-4 py-2.5">Loại điểm</th>
                <th className="px-4 py-2.5">Trạng thái</th>
                <th className="px-4 py-2.5">Mở lại / Khóa</th>
                <th className="px-4 py-2.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {visibleLocks.map((lock) => (
                <tr key={lock._id} className="hover:bg-gray-50">
                  <td className="px-4 py-2.5 font-medium text-blue-700">
                    {renderScopeLabel(lock)}
                  </td>
                  <td className="px-4 py-2.5 font-medium">{lock.academicYear || 'Mọi năm (cũ)'} · {lock.semester}</td>
                  <td className="px-4 py-2.5">
                    {labelForGradeType(lock.gradeType)}
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        lock.effectiveStatus === 'locked'
                          ? 'bg-red-100 text-red-700'
                          : 'bg-green-100 text-green-700'
                      }`}
                    >
                      {{ locked: 'Đang khóa', scheduled: 'Chờ khóa', expired: 'Hết lịch', open: 'Đang mở' }[lock.effectiveStatus] || 'Đang mở'}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-xs text-gray-600">
                    <div>
                      Mở:{' '}
                      {lock.unlockAt
                        ? new Date(lock.unlockAt).toLocaleString('vi-VN')
                        : '—'}
                    </div>
                    <div>
                      Khóa:{' '}
                      {lock.lockAt
                        ? new Date(lock.lockAt).toLocaleString('vi-VN')
                        : '—'}
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button type="button" className="px-2 py-1 text-xs text-blue-700"
                        onClick={() => {
                          setForm({ ...lock, academicYear: lock.academicYear || currentAcademicYear(),
                            gradeLevel: lock.gradeLevel || 10, classId: lock.classId?._id || '',
                            lockAt: localDateTime(lock.lockAt), unlockAt: localDateTime(lock.unlockAt) })
                          window.scrollTo({ top: 0, behavior: 'smooth' })
                        }}>Chỉnh sửa</button>
                      <button
                        type="button"
                        onClick={() => handleQuickToggle(lock)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border ${
                          lock.effectiveStatus === 'locked'
                            ? 'border-green-300 text-green-700 hover:bg-green-50'
                            : 'border-red-300 text-red-700 hover:bg-red-50'
                        }`}
                      >
                        {lock.effectiveStatus === 'locked' ? (
                          <>
                            <Unlock className="w-3.5 h-3.5" /> Mở khóa
                          </>
                        ) : (
                          <>
                            <Lock className="w-3.5 h-3.5" /> Khóa
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setHistoryModal(lock)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border border-gray-300 text-gray-700 hover:bg-gray-100"
                      >
                        <History className="w-3.5 h-3.5" /> Lịch sử
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {historyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[80vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-200 bg-gray-50">
              <h3 className="font-semibold text-gray-900">
                Lịch sử thay đổi — {renderScopeLabel(historyModal)} (
                {historyModal.semester})
              </h3>
              <button
                type="button"
                onClick={() => setHistoryModal(null)}
                className="p-1 rounded-lg hover:bg-gray-200 text-gray-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-3">
              {!historyModal.history || historyModal.history.length === 0 ? (
                <p className="text-sm text-gray-500 text-center py-6">
                  Chưa có lịch sử thay đổi nào được ghi nhận.
                </p>
              ) : (
                [...historyModal.history].reverse().map((h, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-gray-200 p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-gray-800">
                        {h.action}
                      </span>
                      <span className="text-gray-500">
                        {h.updatedAt
                          ? new Date(h.updatedAt).toLocaleString('vi-VN')
                          : ''}
                      </span>
                    </div>
                    <div className="text-gray-600">
                      Người thực hiện:{' '}
                      {h.updatedBy?.fullName || h.updatedBy?.email || 'Admin'}
                    </div>
                    {h.note && (
                      <div className="text-gray-600">Ghi chú: {h.note}</div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
