import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Users,
  Search,
  Plus,
  Edit3,
  Trash2,
  KeyRound,
  FileSpreadsheet,
  Copy,
  Check,
  X,
  RefreshCw,
  AlertCircle,
  ShieldCheck,
  UserCheck,
  UserX,
} from 'lucide-react'
import adminApi from '@/api/adminApi'
import { useToast } from '@/context/ToastContext'

const ROLE_LABELS = {
  admin: { label: 'Quản trị viên', cls: 'bg-purple-50 text-purple-700 border-purple-200' },
  teacher: { label: 'Giáo viên', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  student: { label: 'Học sinh', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  parent: { label: 'Phụ huynh', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
}

const EMPTY_FORM = {
  fullName: '',
  email: '',
  userCode: '',
  role: 'student',
  phone: '',
  className: '',
  isActivated: false,
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const PHONE_REGEX = /^(0|\+84)[0-9]{8,10}$/

const UsersManagementPage = () => {
  const toast = useToast()
  const [users, setUsers] = useState([])
  const [summary, setSummary] = useState({
    total: 0,
    admin: 0,
    teacher: 0,
    student: 0,
    parent: 0,
    activated: 0,
  })
  const [pagination, setPagination] = useState({ page: 1, limit: 15, total: 0, totalPages: 1 })
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [modalOpen, setModalOpen] = useState(false)
  const [editingUser, setEditingUser] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const [tempCreds, setTempCreds] = useState(null)
  const [copied, setCopied] = useState(false)

  const loadUsers = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const params = { page, limit: 15 }
      if (search.trim()) params.search = search.trim()
      if (roleFilter) params.role = roleFilter
      if (statusFilter) params.isActivated = statusFilter

      const res = await adminApi.getUsers(params)
      const payload = res?.data?.data ?? res?.data ?? res
      setUsers(Array.isArray(payload?.users) ? payload.users : [])
      if (payload?.pagination) setPagination(payload.pagination)
      if (payload?.summary) setSummary(payload.summary)
    } catch (err) {
      setError(err?.message || 'Không thể tải danh sách người dùng.')
    } finally {
      setLoading(false)
    }
  }, [page, search, roleFilter, statusFilter])

  useEffect(() => {
    let active = true
    const params = { page, limit: 15 }
    if (search.trim()) params.search = search.trim()
    if (roleFilter) params.role = roleFilter
    if (statusFilter) params.isActivated = statusFilter

    adminApi
      .getUsers(params)
      .then((res) => {
        if (!active) return
        const payload = res?.data?.data ?? res?.data ?? res
        setUsers(Array.isArray(payload?.users) ? payload.users : [])
        if (payload?.pagination) setPagination(payload.pagination)
        if (payload?.summary) setSummary(payload.summary)
        setError('')
      })
      .catch((err) => {
        if (!active) return
        setError(err?.message || 'Không thể tải danh sách người dùng.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
      setTempCreds(null)
    }
  }, [page, search, roleFilter, statusFilter])

  const openCreateModal = () => {
    setEditingUser(null)
    setForm(EMPTY_FORM)
    setFormError('')
    setModalOpen(true)
  }

  const openEditModal = (user) => {
    setEditingUser(user)
    setForm({
      fullName: user.fullName || '',
      email: user.email || '',
      userCode: user.userCode || '',
      role: user.role || 'student',
      phone: user.phone || '',
      className: user.className || user.classRef?.name || '',
      isActivated: Boolean(user.isActivated),
    })
    setFormError('')
    setModalOpen(true)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setFormError('')

    const trimmedName = form.fullName.trim()
    const trimmedCode = form.userCode.trim()
    const trimmedEmail = form.email.trim().toLowerCase()
    const cleanedPhone = form.phone.trim().replace(/[\s.-]+/g, '')

    if (!trimmedName || !trimmedCode || !trimmedEmail) {
      setFormError('Vui lòng nhập đầy đủ họ tên, mã định danh và email.')
      return
    }
    if (trimmedEmail.length > 254 || !EMAIL_REGEX.test(trimmedEmail)) {
      setFormError('Định dạng email không hợp lệ (ví dụ: ten@edulms.edu.vn).')
      return
    }
    if (cleanedPhone && !PHONE_REGEX.test(cleanedPhone)) {
      setFormError('Số điện thoại không hợp lệ (bắt đầu bằng 0 hoặc +84, gồm 9–11 chữ số).')
      return
    }

    const payloadToSend = {
      ...form,
      fullName: trimmedName,
      userCode: trimmedCode.toUpperCase(),
      email: trimmedEmail,
      phone: cleanedPhone,
    }

    setSubmitting(true)
    try {
      if (editingUser) {
        await adminApi.updateUser(editingUser._id, payloadToSend)
        toast.success('Cập nhật thông tin người dùng thành công')
      } else {
        const res = await adminApi.createUser(payloadToSend)
        const payload = res?.data?.data ?? res?.data ?? res
        if (payload?.temporaryPassword) {
          setTempCreds({
            userCode: payload.user?.userCode || payloadToSend.userCode,
            email: payload.user?.email || payloadToSend.email,
            password: payload.temporaryPassword,
          })
          setCopied(false)
        }
        toast.success('Đã tạo tài khoản người dùng mới')
      }
      setModalOpen(false)
      loadUsers()
    } catch (err) {
      const msg = err?.message || 'Không thể lưu thông tin người dùng'
      setFormError(msg)
      toast.error(msg)
    } finally {
      setSubmitting(false)
    }
  }

  const handleResetPassword = async (user) => {
    try {
      const res = await adminApi.resetUserPassword(user._id)
      const payload = res?.data?.data ?? res?.data ?? res
      setTempCreds({
        userCode: payload.userCode || user.userCode,
        email: payload.email || user.email,
        password: payload.temporaryPassword,
      })
      setCopied(false)
      toast.success(`Đã cấp lại mật khẩu tạm cho ${user.userCode}`)
    } catch (err) {
      toast.error(err?.message || 'Không thể đặt lại mật khẩu')
    }
  }

  const handleToggleActivation = async (user) => {
    try {
      await adminApi.updateUser(user._id, { isActivated: !user.isActivated })
      toast.success(
        user.isActivated ? `Đã khóa tài khoản ${user.userCode}` : `Đã kích hoạt ${user.userCode}`
      )
      loadUsers()
    } catch (err) {
      toast.error(err?.message || 'Không thể cập nhật trạng thái tài khoản')
    }
  }

  const handleDeleteUser = async (user) => {
    if (!window.confirm(`Xác nhận xóa tài khoản ${user.fullName} (${user.userCode})?`)) return
    try {
      await adminApi.deleteUser(user._id)
      toast.success(`Đã xóa tài khoản ${user.userCode}`)
      loadUsers()
    } catch (err) {
      toast.error(err?.message || 'Không thể xóa tài khoản')
    }
  }

  const handleCopyPassword = async () => {
    if (!tempCreds?.password) return
    try {
      await navigator.clipboard.writeText(tempCreds.password)
      setCopied(true)
    } catch {
      toast.info('Vui lòng sao chép thủ công mật khẩu tạm')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Quản lý người dùng</h1>
          <p className="text-sm text-slate-500 mt-1">
            Quản lý tài khoản Admin, Giáo viên, Học sinh và Phụ huynh trong toàn trường.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/admin/import-users"
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            Import Excel
          </Link>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-xl hover:bg-blue-700"
          >
            <Plus className="w-4 h-4" />
            Thêm người dùng
          </button>
        </div>
      </div>

      {/* Thẻ tóm tắt */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {[
          { label: 'Tổng tài khoản', value: summary.total, color: 'text-slate-900' },
          { label: 'Giáo viên', value: summary.teacher, color: 'text-emerald-700' },
          { label: 'Học sinh', value: summary.student, color: 'text-blue-700' },
          { label: 'Phụ huynh', value: summary.parent, color: 'text-amber-700' },
          { label: 'Đã kích hoạt', value: summary.activated, color: 'text-indigo-700' },
        ].map((card) => (
          <div key={card.label} className="bg-white rounded-xl border border-slate-100 p-4 shadow-sm">
            <p className="text-xs font-medium text-slate-500">{card.label}</p>
            <p className={`text-2xl font-bold mt-1 ${card.color}`}>{card.value}</p>
          </div>
        ))}
      </div>

      {/* Banner mật khẩu tạm vừa cấp */}
      {tempCreds && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="text-sm text-amber-900">
            <p className="font-semibold flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-amber-700" />
              Mật khẩu tạm thời (chỉ hiển thị một lần)
            </p>
            <p className="mt-1">
              Mã: <span className="font-mono font-semibold">{tempCreds.userCode}</span> • Email:{' '}
              <span className="font-medium">{tempCreds.email}</span> • Mật khẩu:{' '}
              <code className="px-2 py-0.5 bg-white border border-amber-300 rounded font-mono font-bold">
                {tempCreds.password}
              </code>
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyPassword}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-amber-300 text-amber-900 rounded-lg hover:bg-amber-100"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Đã chép' : 'Sao chép'}
            </button>
            <button
              type="button"
              onClick={() => setTempCreds(null)}
              aria-label="Đóng thông báo mật khẩu tạm"
              className="p-1.5 text-amber-700 hover:bg-amber-100 rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Bộ lọc */}
      <div className="bg-white rounded-2xl border border-slate-100 p-4 shadow-sm flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
            placeholder="Tìm theo họ tên, email hoặc mã định danh..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <select
          aria-label="Lọc theo vai trò"
          value={roleFilter}
          onChange={(e) => {
            setRoleFilter(e.target.value)
            setPage(1)
          }}
          className="w-full md:w-auto px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
        >
          <option value="">Tất cả vai trò</option>
          <option value="admin">Quản trị viên</option>
          <option value="teacher">Giáo viên</option>
          <option value="student">Học sinh</option>
          <option value="parent">Phụ huynh</option>
        </select>
        <select
          aria-label="Lọc theo trạng thái kích hoạt"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value)
            setPage(1)
          }}
          className="w-full md:w-auto px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
        >
          <option value="">Mọi trạng thái</option>
          <option value="true">Đã kích hoạt</option>
          <option value="false">Chưa kích hoạt</option>
        </select>
      </div>

      {/* Trạng thái lỗi */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-red-700 text-sm">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={loadUsers}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-red-600 text-white rounded-lg hover:bg-red-700"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Thử lại
          </button>
        </div>
      )}

      {/* Bảng danh sách */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        {loading ? (
          <div data-testid="users-loading" className="p-6 space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-12 bg-slate-100 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : users.length === 0 ? (
          <div className="py-12 text-center text-slate-500">
            <Users className="w-10 h-10 mx-auto text-slate-300 mb-2" />
            <p className="text-sm font-medium">Không tìm thấy người dùng phù hợp.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-xs uppercase text-slate-500">
                  <th className="py-3 px-4">Mã</th>
                  <th className="py-3 px-4">Họ tên & Email</th>
                  <th className="py-3 px-4">Vai trò</th>
                  <th className="py-3 px-4">Lớp</th>
                  <th className="py-3 px-4">Trạng thái</th>
                  <th className="py-3 px-4 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => {
                  const roleMeta = ROLE_LABELS[u.role] || ROLE_LABELS.student
                  return (
                    <tr key={u._id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-700">
                        {u.userCode}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900">{u.fullName}</p>
                        <p className="text-xs text-slate-500">{u.email}</p>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium border ${roleMeta.cls}`}
                        >
                          {roleMeta.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {u.classRef?.name || u.className || '—'}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${
                            u.isActivated
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {u.isActivated ? 'Đã kích hoạt' : 'Chưa kích hoạt'}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(u)}
                            title="Chỉnh sửa"
                            className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleResetPassword(u)}
                            title="Cấp lại mật khẩu tạm"
                            className="p-1.5 text-slate-500 hover:text-amber-600 hover:bg-amber-50 rounded-lg"
                          >
                            <KeyRound className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleActivation(u)}
                            title={u.isActivated ? 'Khóa tài khoản' : 'Kích hoạt tài khoản'}
                            className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg"
                          >
                            {u.isActivated ? (
                              <UserX className="w-4 h-4" />
                            ) : (
                              <UserCheck className="w-4 h-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteUser(u)}
                            title="Xóa tài khoản"
                            className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Phân trang */}
        {pagination.totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 text-sm">
            <span className="text-slate-500">
              Trang {pagination.page} / {pagination.totalPages} ({pagination.total} tài khoản)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1 rounded-lg border border-slate-200 disabled:opacity-40"
              >
                Trước
              </button>
              <button
                type="button"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1 rounded-lg border border-slate-200 disabled:opacity-40"
              >
                Sau
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modal Thêm / Sửa người dùng */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-4 sm:p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-slate-900">
                {editingUser ? 'Cập nhật người dùng' : 'Thêm người dùng mới'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {formError && (
                <div
                  role="alert"
                  className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl px-3 py-2.5 flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Họ và tên *</label>
                  <input
                    required
                    type="text"
                    value={form.fullName}
                    onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Mã định danh *</label>
                  <input
                    required
                    type="text"
                    value={form.userCode}
                    onChange={(e) => setForm((f) => ({ ...f, userCode: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl uppercase"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Email *</label>
                <input
                  required
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Vai trò</label>
                  <select
                    value={form.role}
                    onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
                  >
                    <option value="student">Học sinh</option>
                    <option value="teacher">Giáo viên</option>
                    <option value="parent">Phụ huynh</option>
                    <option value="admin">Quản trị viên</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Lớp (nếu có)</label>
                  <input
                    type="text"
                    value={form.className}
                    onChange={(e) => setForm((f) => ({ ...f, className: e.target.value }))}
                    placeholder="VD: 10A1"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Số điện thoại</label>
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={form.isActivated}
                  onChange={(e) => setForm((f) => ({ ...f, isActivated: e.target.checked }))}
                  className="rounded border-slate-300"
                />
                Kích hoạt tài khoản ngay
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-xl disabled:opacity-50"
                >
                  {submitting ? 'Đang lưu...' : editingUser ? 'Lưu thay đổi' : 'Tạo tài khoản'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default UsersManagementPage

