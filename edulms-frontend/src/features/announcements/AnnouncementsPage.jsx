import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Edit2,
  Eye,
  FileText,
  Inbox,
  Megaphone,
  Paperclip,
  Pin,
  Plus,
  Search,
  Send,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react'
import { useAuth } from '@/context/useAuth'
import announcementApi from '@/api/announcementApi'
import LoadingSpinner from '@/components/common/LoadingSpinner'
import AdminPagination from '@/components/admin/AdminPagination'

const SCOPE_LABELS = {
  system: 'Toàn hệ thống',
  roles: 'Theo vai trò',
  grade: 'Theo khối',
  class: 'Theo lớp',
  class_students: 'Học sinh trong lớp',
  class_parents: 'Phụ huynh trong lớp',
  class_both: 'Học sinh & Phụ huynh lớp',
  individuals: 'Cá nhân trong lớp',
}

const STATUS_BADGE = {
  sent: { label: 'Đã gửi', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  draft: { label: 'Bản nháp', className: 'bg-slate-100 text-slate-700 border-slate-300' },
  scheduled: { label: 'Hẹn giờ', className: 'bg-amber-50 text-amber-800 border-amber-300' },
  recalled: { label: 'Đã thu hồi', className: 'bg-rose-50 text-rose-700 border-rose-200' },
}

const formatDateTime = (dt) => {
  if (!dt) return '—'
  const d = new Date(dt)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

const getErrMsg = (err, fallback) =>
  err?.message || err?.response?.data?.message || fallback

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024
const ALLOWED_ATTACHMENT_EXTS = ['.pdf', '.doc', '.docx']
const ALLOWED_ATTACHMENT_MIMES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]

const formatFileSize = (bytes) => {
  const num = Number(bytes) || 0
  if (num <= 0) return ''
  if (num < 1024) return `${num} B`
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`
  return `${(num / (1024 * 1024)).toFixed(2)} MB`
}

export const AnnouncementsPage = () => {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const role = user?.role || 'student'
  const canCompose = role === 'admin' || role === 'teacher'

  const queryTab = searchParams.get('tab')
  const queryAnnouncementId = searchParams.get('announcementId')

  const [activeTab, setActiveTab] = useState(() => {
    if (queryTab === 'inbox' || queryAnnouncementId) return 'inbox'
    return canCompose ? 'sent' : 'inbox'
  })
  const [alert, setAlert] = useState(null)

  // Inbox state
  const [inboxItems, setInboxItems] = useState([])
  const [inboxFilter, setInboxFilter] = useState('all')
  const [inboxSearch, setInboxSearch] = useState('')
  const [inboxPage, setInboxPage] = useState(1)
  const [inboxPagination, setInboxPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 })
  const [unreadCount, setUnreadCount] = useState(0)

  // Sent state
  const [sentItems, setSentItems] = useState([])
  const [sentStatus, setSentStatus] = useState('')
  const [sentSearch, setSentSearch] = useState('')
  const [sentPage, setSentPage] = useState(1)
  const [sentPagination, setSentPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 })
  const [loadingList, setLoadingList] = useState(true)

  // Compose / Edit Modal state
  const [isComposeOpen, setIsComposeOpen] = useState(false)
  const [editingItem, setEditingItem] = useState(null)
  const [audienceClasses, setAudienceClasses] = useState([])
  const [classMembers, setClassMembers] = useState({ students: [], parents: [] })
  const [formState, setFormState] = useState({
    title: '',
    content: '',
    priority: 'normal',
    isPinned: false,
    targetScope: role === 'admin' ? 'system' : 'class_both',
    targetRoles: ['student'],
    gradeLevel: 10,
    classId: '',
    targetRecipientIds: [],
    attachments: [],
    scheduledAt: '',
  })
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')
  const [uploadingAttachment, setUploadingAttachment] = useState(false)
  const [attachmentError, setAttachmentError] = useState('')

  // Detail & Read-Tracking Modal state
  const [detailModal, setDetailModal] = useState(null)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [recipientsData, setRecipientsData] = useState(null)
  const [recipientsStatus, setRecipientsStatus] = useState('all')
  const [recipientsPage, setRecipientsPage] = useState(1)

  const loadUnreadCount = useCallback(async () => {
    try {
      const res = await announcementApi.getUnreadCount()
      setUnreadCount(res?.data?.unreadCount ?? 0)
    } catch {
      // Bỏ qua lỗi badge phụ
    }
  }, [])

  const loadSent = useCallback(async () => {
    if (!canCompose) return
    try {
      setLoadingList(true)
      const res = await announcementApi.getSent({
        status: sentStatus || undefined,
        search: sentSearch.trim() || undefined,
        page: sentPage,
        limit: 10,
      })
      const payload = res?.data ?? res
      setSentItems(payload?.announcements || [])
      if (payload?.pagination) setSentPagination(payload.pagination)
    } catch (err) {
      setAlert({ type: 'error', message: getErrMsg(err, 'Không thể tải danh sách thông báo đã gửi.') })
    } finally {
      setLoadingList(false)
    }
  }, [canCompose, sentStatus, sentSearch, sentPage])

  useEffect(() => {
    let active = true
    announcementApi
      .getUnreadCount()
      .then((res) => {
        if (active) setUnreadCount(res?.data?.unreadCount ?? 0)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    let active = true
    const req =
      activeTab === 'inbox'
        ? announcementApi.getInbox({
            filter: inboxFilter,
            search: inboxSearch.trim() || undefined,
            page: inboxPage,
            limit: 10,
          })
        : canCompose
          ? announcementApi.getSent({
              status: sentStatus || undefined,
              search: sentSearch.trim() || undefined,
              page: sentPage,
              limit: 10,
            })
          : null

    if (!req) return undefined

    req
      .then((res) => {
        if (!active) return
        const payload = res?.data ?? res
        if (activeTab === 'inbox') {
          setInboxItems(payload?.announcements || [])
          if (payload?.pagination) setInboxPagination(payload.pagination)
        } else {
          setSentItems(payload?.announcements || [])
          if (payload?.pagination) setSentPagination(payload.pagination)
        }
      })
      .catch((err) => {
        if (!active) return
        setAlert({
          type: 'error',
          message: getErrMsg(err, 'Không thể tải danh sách thông báo.'),
        })
      })
      .finally(() => {
        if (active) setLoadingList(false)
      })

    return () => {
      active = false
    }
  }, [activeTab, canCompose, inboxFilter, inboxSearch, inboxPage, sentStatus, sentSearch, sentPage])

  const loadAudienceClasses = async () => {
    try {
      const res = await announcementApi.getAudienceOptions()
      const list = res?.data?.classes || []
      setAudienceClasses(list)
      return list
    } catch {
      setAudienceClasses([])
      return []
    }
  }

  const loadClassMembers = async (classId) => {
    if (!classId) {
      setClassMembers({ students: [], parents: [] })
      return
    }
    try {
      const res = await announcementApi.getAudienceOptions({ classId })
      setClassMembers(res?.data?.classMembers || { students: [], parents: [] })
    } catch {
      setClassMembers({ students: [], parents: [] })
    }
  }

  const openComposeModal = async (itemToEdit = null) => {
    setFormError('')
    setAttachmentError('')
    setEditingItem(itemToEdit)
    const classes = await loadAudienceClasses()
    const defaultClassId = itemToEdit?.classId?._id || itemToEdit?.classId || classes[0]?._id || ''

    if (itemToEdit) {
      setFormState({
        title: itemToEdit.title || '',
        content: itemToEdit.content || '',
        priority: itemToEdit.priority || 'normal',
        isPinned: Boolean(itemToEdit.isPinned),
        targetScope: itemToEdit.targetScope || (role === 'admin' ? 'system' : 'class_both'),
        targetRoles: itemToEdit.targetRoles?.length ? itemToEdit.targetRoles : ['student'],
        gradeLevel: itemToEdit.gradeLevel || 10,
        classId: defaultClassId,
        targetRecipientIds: itemToEdit.targetRecipientIds || [],
        attachments: Array.isArray(itemToEdit.attachments) ? itemToEdit.attachments : [],
        scheduledAt: itemToEdit.scheduledAt
          ? new Date(itemToEdit.scheduledAt).toISOString().slice(0, 16)
          : '',
      })
    } else {
      setFormState({
        title: '',
        content: '',
        priority: 'normal',
        isPinned: false,
        targetScope: role === 'admin' ? 'system' : 'class_both',
        targetRoles: ['student'],
        gradeLevel: 10,
        classId: defaultClassId,
        targetRecipientIds: [],
        attachments: [],
        scheduledAt: '',
      })
    }

    if (role === 'teacher' && defaultClassId) {
      loadClassMembers(defaultClassId)
    }
    setIsComposeOpen(true)
  }

  const handleAttachmentFileChange = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    setAttachmentError('')

    if ((formState.attachments || []).length >= 5) {
      setAttachmentError('Chỉ được đính kèm tối đa 5 tệp cho mỗi thông báo.')
      return
    }

    const lowerName = (file.name || '').toLowerCase()
    const hasValidExt = ALLOWED_ATTACHMENT_EXTS.some((ext) => lowerName.endsWith(ext))
    const hasValidMime = !file.type || ALLOWED_ATTACHMENT_MIMES.includes(file.type)
    if (!hasValidExt || !hasValidMime) {
      setAttachmentError(
        'Định dạng tệp không hợp lệ! Chỉ cho phép đính kèm tệp PDF (.pdf) hoặc Word (.doc, .docx).'
      )
      return
    }

    if (file.size <= 0) {
      setAttachmentError('Tệp rỗng, vui lòng chọn tệp khác.')
      return
    }

    if (file.size >= MAX_ATTACHMENT_BYTES) {
      setAttachmentError(
        `Dung lượng tệp (${formatFileSize(file.size)}) vượt giới hạn! Vui lòng chọn tệp nhỏ hơn 10MB.`
      )
      return
    }

    try {
      setUploadingAttachment(true)
      const res = await announcementApi.uploadAttachment(file)
      const data = res?.data ?? res ?? {}
      if (!data.url) {
        throw new Error('Máy chủ không trả về đường dẫn tệp sau khi tải lên.')
      }

      const uploadedAtt = {
        name: file.name,
        url: data.url,
        publicId: data.publicId || '',
        format: data.format || lowerName.split('.').pop() || '',
        fileType: data.fileType || 'document',
        fileSize: data.fileSize || file.size,
      }

      setFormState((prev) => ({
        ...prev,
        attachments: [...(prev.attachments || []), uploadedAtt],
      }))
    } catch (err) {
      setAttachmentError(
        getErrMsg(err, 'Không thể tải tệp lên. Vui lòng kiểm tra định dạng PDF/Word (< 10MB) và thử lại.')
      )
    } finally {
      setUploadingAttachment(false)
    }
  }

  const handleRemoveAttachment = (indexToRemove) => {
    setFormState((prev) => ({
      ...prev,
      attachments: (prev.attachments || []).filter((_, idx) => idx !== indexToRemove),
    }))
  }

  const handleSubmitCompose = async (submitStatus) => {
    setFormError('')
    if (!formState.title.trim() || formState.title.trim().length < 2) {
      setFormError('Vui lòng nhập tiêu đề thông báo (tối thiểu 2 ký tự).')
      return
    }
    if (!formState.content.trim() || formState.content.trim().length < 2) {
      setFormError('Vui lòng nhập nội dung thông báo.')
      return
    }
    if (submitStatus === 'scheduled' && !formState.scheduledAt) {
      setFormError('Vui lòng chọn ngày giờ hẹn gửi.')
      return
    }

    const attachments = Array.isArray(formState.attachments) ? formState.attachments : []

    const payload = {
      title: formState.title.trim(),
      content: formState.content.trim(),
      priority: formState.priority,
      isPinned: formState.isPinned,
      status: submitStatus,
      targetScope: formState.targetScope,
      targetRoles: formState.targetScope === 'roles' ? formState.targetRoles : [],
      gradeLevel: formState.targetScope === 'grade' ? Number(formState.gradeLevel) : null,
      classId: ['class', 'class_students', 'class_parents', 'class_both', 'individuals'].includes(
        formState.targetScope
      )
        ? formState.classId || null
        : null,
      targetRecipientIds:
        formState.targetScope === 'individuals' ? formState.targetRecipientIds : [],
      attachments,
      scheduledAt: submitStatus === 'scheduled' ? new Date(formState.scheduledAt).toISOString() : null,
    }

    try {
      setSubmitting(true)
      if (editingItem) {
        await announcementApi.updateAnnouncement(editingItem._id, payload)
        setAlert({ type: 'success', message: 'Đã cập nhật thông báo thành công.' })
      } else {
        await announcementApi.createAnnouncement(payload)
        setAlert({
          type: 'success',
          message:
            submitStatus === 'draft'
              ? 'Đã lưu thông báo dưới dạng bản nháp.'
              : submitStatus === 'scheduled'
                ? 'Đã hẹn giờ gửi thông báo thành công.'
                : 'Đã gửi thông báo thành công!',
        })
      }
      setIsComposeOpen(false)
      setActiveTab('sent')
      loadSent()
      loadUnreadCount()
      window.dispatchEvent(new Event('announcements:updated'))
    } catch (err) {
      setFormError(getErrMsg(err, 'Không thể lưu thông báo.'))
    } finally {
      setSubmitting(false)
    }
  }

  const handleRecall = async (item) => {
    if (!window.confirm(`Bạn có chắc muốn thu hồi thông báo "${item.title}" không?`)) return
    try {
      await announcementApi.recallAnnouncement(item._id)
      setAlert({ type: 'success', message: 'Đã thu hồi thông báo thành công.' })
      loadSent()
      loadUnreadCount()
      window.dispatchEvent(new Event('announcements:updated'))
    } catch (err) {
      setAlert({ type: 'error', message: getErrMsg(err, 'Không thể thu hồi thông báo.') })
    }
  }

  const loadRecipients = useCallback(async (annId, status = 'all', page = 1) => {
    try {
      const res = await announcementApi.getRecipients(annId, { status, page, limit: 10 })
      setRecipientsData(res?.data ?? res)
    } catch {
      setRecipientsData(null)
    }
  }, [])

  const openDetailModal = useCallback(
    async (item) => {
      try {
        setLoadingDetail(true)
        setRecipientsData(null)
        setRecipientsStatus('all')
        setRecipientsPage(1)
        const res = await announcementApi.getDetail(item._id)
        const detail = res?.data ?? res
        setDetailModal(detail)
        loadUnreadCount()
        window.dispatchEvent(new Event('announcements:updated'))
        setInboxItems((prev) =>
          prev.map((a) => (a._id === item._id ? { ...a, isRead: true, readAt: detail.readAt } : a))
        )
        if (
          canCompose &&
          (role === 'admin' || detail.sender?._id === user?.id || detail.sender?._id === user?._id)
        ) {
          loadRecipients(item._id, 'all', 1)
        }
      } catch (err) {
        setAlert({ type: 'error', message: getErrMsg(err, 'Không thể tải chi tiết thông báo.') })
      } finally {
        setLoadingDetail(false)
      }
    },
    [canCompose, loadRecipients, loadUnreadCount, role, user]
  )

  // Khi người dùng click vào chi tiết từ chuông thông báo (?tab=inbox&announcementId=...) -> chuyển sang Hộp thư & mở chi tiết
  useEffect(() => {
    if (!queryAnnouncementId && queryTab !== 'inbox') return undefined
    let active = true
    Promise.resolve().then(() => {
      if (!active) return
      setActiveTab('inbox')
      if (queryAnnouncementId) {
        void openDetailModal({ _id: queryAnnouncementId })
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev)
            next.delete('announcementId')
            return next
          },
          { replace: true }
        )
      }
    })
    return () => {
      active = false
    }
  }, [queryAnnouncementId, queryTab, openDetailModal, setSearchParams])

  return (
    <div className="space-y-6 w-full">
      {/* Header trang */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 flex items-center gap-2.5">
              <Megaphone className="w-6 h-6 text-indigo-600 shrink-0" />
              <span>Thông báo hệ thống & Lớp học</span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              {canCompose
                ? 'Soạn, hẹn giờ, gửi thông báo 1 chiều theo đúng phạm vi phân quyền và theo dõi tỷ lệ đã xem.'
                : 'Xem thông báo chính thức từ nhà trường và giáo viên, lọc tin quan trọng và đánh dấu đã đọc.'}
            </p>
          </div>

          {canCompose && (
            <button
              type="button"
              onClick={() => openComposeModal(null)}
              data-testid="compose-announcement-btn"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Soạn thông báo mới</span>
            </button>
          )}
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-2 pt-3 border-t border-slate-100 flex-wrap">
          {canCompose && (
            <button
              type="button"
              onClick={() => setActiveTab('sent')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors ${
                activeTab === 'sent'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Send className="w-4 h-4" />
              <span>Thông báo đã gửi / Nháp</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setActiveTab('inbox')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors ${
              activeTab === 'inbox'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Inbox className="w-4 h-4" />
            <span>Hộp thư đã nhận</span>
            {unreadCount > 0 && (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-500 text-white">
                {unreadCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {alert && (
        <div
          role="alert"
          className={`flex items-center justify-between gap-2 p-3.5 rounded-xl border text-sm ${
            alert.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {alert.type === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{alert.message}</span>
          </div>
          <button type="button" onClick={() => setAlert(null)} className="p-1">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ==================== TAB HỘP THƯ ĐÃ NHẬN ==================== */}
      {activeTab === 'inbox' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                { key: 'all', label: 'Tất cả' },
                { key: 'unread', label: 'Chưa đọc' },
                { key: 'important', label: 'Quan trọng' },
              ].map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => {
                    setInboxFilter(f.key)
                    setInboxPage(1)
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    inboxFilter === f.key
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Tìm tiêu đề, nội dung..."
                value={inboxSearch}
                onChange={(e) => {
                  setInboxSearch(e.target.value)
                  setInboxPage(1)
                }}
                className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl"
              />
            </div>
          </div>

          {loadingList ? (
            <div className="py-12 flex justify-center">
              <LoadingSpinner text="Đang tải hộp thư thông báo..." />
            </div>
          ) : inboxItems.length === 0 ? (
            <div className="py-12 text-center px-4">
              <Inbox className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-700">Chưa có thông báo nào phù hợp</p>
              <p className="text-xs text-slate-500 mt-1">
                Các thông báo từ nhà trường và giáo viên sẽ hiển thị tại đây.
              </p>
            </div>
          ) : (
            <>
              <div className="divide-y divide-slate-100">
                {inboxItems.map((item) => (
                  <div
                    key={item._id}
                    onClick={() => openDetailModal(item)}
                    className={`p-4 hover:bg-slate-50 cursor-pointer transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      !item.isRead ? 'bg-indigo-50/35' : ''
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        {!item.isRead && (
                          <span className="w-2 h-2 rounded-full bg-indigo-600 shrink-0" />
                        )}
                        {item.isPinned && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                            <Pin className="w-3 h-3" /> Đã ghim
                          </span>
                        )}
                        {item.priority === 'important' && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 border border-rose-200">
                            Quan trọng
                          </span>
                        )}
                        <h3 className="text-sm font-bold text-slate-900 truncate">{item.title}</h3>
                        {item.editedAt && (
                          <span className="text-[11px] italic text-slate-400">(Đã chỉnh sửa)</span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 line-clamp-1">{item.content}</p>
                      <p className="text-[11px] text-slate-400">
                        Người gửi: <strong className="text-slate-600">{item.sender?.fullName || 'Hệ thống'}</strong>
                        {item.classId?.name ? ` · Lớp ${item.classId.name}` : ''} ·{' '}
                        {formatDateTime(item.sentAt || item.createdAt)}
                      </p>
                    </div>

                    <button
                      type="button"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800 shrink-0"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Xem chi tiết</span>
                    </button>
                  </div>
                ))}
              </div>
              <AdminPagination
                page={inboxPagination.page}
                totalPages={inboxPagination.totalPages}
                total={inboxPagination.total}
                pageSize={inboxPagination.limit}
                onPageChange={setInboxPage}
                itemLabel="thông báo"
              />
            </>
          )}
        </div>
      )}

      {/* ==================== TAB ĐÃ GỬI / QUẢN LÝ (ADMIN & TEACHER) ==================== */}
      {activeTab === 'sent' && canCompose && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <select
                aria-label="Lọc theo trạng thái"
                value={sentStatus}
                onChange={(e) => {
                  setSentStatus(e.target.value)
                  setSentPage(1)
                }}
                className="px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl bg-white"
              >
                <option value="">Tất cả trạng thái</option>
                <option value="sent">Đã gửi</option>
                <option value="draft">Bản nháp</option>
                <option value="scheduled">Hẹn giờ gửi</option>
              </select>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Tìm thông báo đã gửi..."
                value={sentSearch}
                onChange={(e) => {
                  setSentSearch(e.target.value)
                  setSentPage(1)
                }}
                className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl"
              />
            </div>
          </div>

          {loadingList ? (
            <div className="py-12 flex justify-center">
              <LoadingSpinner text="Đang tải danh sách thông báo..." />
            </div>
          ) : sentItems.length === 0 ? (
            <div className="py-12 text-center px-4">
              <Megaphone className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-700">Chưa có thông báo nào</p>
              <p className="text-xs text-slate-500 mt-1">
                Bấm &quot;Soạn thông báo mới&quot; để gửi thông báo đến lớp hoặc toàn trường.
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4">Tiêu đề</th>
                      <th className="py-3 px-4">Phạm vi</th>
                      <th className="py-3 px-4">Trạng thái</th>
                      <th className="py-3 px-4 text-right">Đã xem</th>
                      <th className="py-3 px-4">Thời gian</th>
                      <th className="py-3 px-4 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sentItems.map((item) => {
                      const st = STATUS_BADGE[item.status] || STATUS_BADGE.sent
                      return (
                        <tr key={item._id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 max-w-xs">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {item.isPinned && <Pin className="w-3.5 h-3.5 text-amber-600 shrink-0" />}
                              <span className="font-semibold text-slate-900 truncate">{item.title}</span>
                              {item.priority === 'important' && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-700">
                                  Quan trọng
                                </span>
                              )}
                              {item.editedAt && (
                                <span className="text-[10px] italic text-slate-400">(Đã chỉnh sửa)</span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                            {SCOPE_LABELS[item.targetScope] || item.targetScope}
                            {item.classId?.name ? ` (${item.classId.name})` : ''}
                            {item.gradeLevel ? ` (Khối ${item.gradeLevel})` : ''}
                          </td>
                          <td className="py-3 px-4">
                            <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${st.className}`}>
                              {st.label}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right font-semibold text-slate-800 whitespace-nowrap">
                            {item.status === 'sent' ? `${item.readCount}/${item.totalRecipients}` : '—'}
                          </td>
                          <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                            {formatDateTime(item.sentAt || item.scheduledAt || item.createdAt)}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openDetailModal(item)}
                                title="Xem chi tiết & danh sách người đọc"
                                className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openComposeModal(item)}
                                title="Chỉnh sửa"
                                className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRecall(item)}
                                title="Thu hồi thông báo"
                                className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg"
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
              <AdminPagination
                page={sentPagination.page}
                totalPages={sentPagination.totalPages}
                total={sentPagination.total}
                pageSize={sentPagination.limit}
                onPageChange={setSentPage}
                itemLabel="thông báo"
              />
            </>
          )}
        </div>
      )}

      {/* ==================== MODAL SOẠN / CHỈNH SỬA THÔNG BÁO ==================== */}
      {isComposeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Megaphone className="w-5 h-5 text-indigo-600" />
                {editingItem ? 'Chỉnh sửa thông báo' : 'Soạn thông báo mới'}
              </h2>
              <button
                type="button"
                onClick={() => setIsComposeOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {formError && (
                <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {formError}
                </div>
              )}

              {/* Phạm vi người nhận theo Role */}
              {(!editingItem || editingItem.status !== 'sent') && (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  <label className="block text-xs font-bold text-slate-700">
                    Phạm vi người nhận *
                  </label>
                  <select
                    aria-label="Phạm vi người nhận"
                    value={formState.targetScope}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, targetScope: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                  >
                    {role === 'admin' ? (
                      <>
                        <option value="system">Toàn hệ thống</option>
                        <option value="roles">Theo vai trò (Giáo viên / Học sinh / Phụ huynh)</option>
                        <option value="grade">Theo khối học</option>
                        <option value="class">Theo lớp cụ thể</option>
                      </>
                    ) : (
                      <>
                        <option value="class_both">Cả học sinh & phụ huynh của lớp</option>
                        <option value="class_students">Chỉ học sinh của lớp</option>
                        <option value="class_parents">Chỉ phụ huynh của lớp</option>
                        <option value="individuals">Chọn cá nhân trong lớp</option>
                      </>
                    )}
                  </select>

                  {role === 'admin' && formState.targetScope === 'roles' && (
                    <div className="flex flex-wrap gap-3 pt-1">
                      {[
                        { value: 'teacher', label: 'Tất cả Giáo viên' },
                        { value: 'student', label: 'Tất cả Học sinh' },
                        { value: 'parent', label: 'Tất cả Phụ huynh' },
                      ].map((r) => (
                        <label key={r.value} className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                          <input
                            type="checkbox"
                            checked={formState.targetRoles.includes(r.value)}
                            onChange={(e) =>
                              setFormState((prev) => ({
                                ...prev,
                                targetRoles: e.target.checked
                                  ? [...prev.targetRoles, r.value]
                                  : prev.targetRoles.filter((x) => x !== r.value),
                              }))
                            }
                          />
                          {r.label}
                        </label>
                      ))}
                    </div>
                  )}

                  {role === 'admin' && formState.targetScope === 'grade' && (
                    <select
                      value={formState.gradeLevel}
                      onChange={(e) =>
                        setFormState((prev) => ({ ...prev, gradeLevel: Number(e.target.value) }))
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                    >
                      <option value={10}>Khối 10</option>
                      <option value={11}>Khối 11</option>
                      <option value={12}>Khối 12</option>
                    </select>
                  )}

                  {['class', 'class_students', 'class_parents', 'class_both', 'individuals'].includes(
                    formState.targetScope
                  ) && (
                    <select
                      aria-label="Chọn lớp học"
                      value={formState.classId}
                      onChange={(e) => {
                        const cid = e.target.value
                        setFormState((prev) => ({ ...prev, classId: cid, targetRecipientIds: [] }))
                        if (role === 'teacher') loadClassMembers(cid)
                      }}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                    >
                      <option value="">-- Chọn lớp học --</option>
                      {audienceClasses.map((c) => (
                        <option key={c._id} value={c._id}>
                          Lớp {c.name} ({c.academicYear})
                        </option>
                      ))}
                    </select>
                  )}

                  {role === 'teacher' && formState.targetScope === 'individuals' && (
                    <div className="max-h-36 overflow-y-auto border border-slate-200 rounded-xl p-2 bg-white space-y-1">
                      {[...(classMembers.students || []), ...(classMembers.parents || [])].length === 0 ? (
                        <p className="text-xs text-slate-400 p-2">Không có thành viên nào trong lớp.</p>
                      ) : (
                        [...(classMembers.students || []), ...(classMembers.parents || [])].map((m) => (
                          <label key={m._id} className="flex items-center gap-2 text-xs p-1 hover:bg-slate-50 rounded">
                            <input
                              type="checkbox"
                              checked={formState.targetRecipientIds.includes(m._id)}
                              onChange={(e) =>
                                setFormState((prev) => ({
                                  ...prev,
                                  targetRecipientIds: e.target.checked
                                    ? [...prev.targetRecipientIds, m._id]
                                    : prev.targetRecipientIds.filter((id) => id !== m._id),
                                }))
                              }
                            />
                            <span className="font-medium text-slate-800">{m.fullName}</span>
                            <span className="text-slate-400">
                              ({m.role === 'parent' ? 'Phụ huynh' : 'Học sinh'} · {m.userCode})
                            </span>
                          </label>
                        ))
                      )}
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tiêu đề *</label>
                <input
                  type="text"
                  value={formState.title}
                  onChange={(e) => setFormState((prev) => ({ ...prev, title: e.target.value }))}
                  placeholder="Ví dụ: Thông báo lịch kiểm tra giữa học kỳ I..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nội dung *</label>
                <textarea
                  rows={5}
                  value={formState.content}
                  onChange={(e) => setFormState((prev) => ({ ...prev, content: e.target.value }))}
                  placeholder="Nhập nội dung thông báo chi tiết..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Mức độ</label>
                  <select
                    value={formState.priority}
                    onChange={(e) => setFormState((prev) => ({ ...prev, priority: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                  >
                    <option value="normal">Bình thường</option>
                    <option value="important">Quan trọng</option>
                  </select>
                </div>
                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={formState.isPinned}
                      onChange={(e) =>
                        setFormState((prev) => ({ ...prev, isPinned: e.target.checked }))
                      }
                    />
                    <Pin className="w-4 h-4 text-amber-600" />
                    Ghim thông báo lên đầu
                  </label>
                </div>
              </div>

              {/* Đính kèm tài liệu PDF / Word (< 10MB) */}
              <div className="space-y-2.5 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Tệp đính kèm (tùy chọn — tối đa 5 tệp)
                    </label>
                    <p className="text-[11px] text-slate-500">
                      Hỗ trợ tệp PDF (.pdf) và Word (.doc, .docx), dung lượng nhỏ hơn 10MB.
                    </p>
                  </div>

                  <label
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                      uploadingAttachment || (formState.attachments || []).length >= 5
                        ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                        : 'bg-white text-indigo-700 border-indigo-200 hover:bg-indigo-50 cursor-pointer'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingAttachment ? 'Đang tải lên...' : 'Chọn tệp PDF / Word'}</span>
                    <input
                      type="file"
                      data-testid="announcement-file-input"
                      accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                      disabled={uploadingAttachment || (formState.attachments || []).length >= 5}
                      onChange={handleAttachmentFileChange}
                      className="hidden"
                    />
                  </label>
                </div>

                {attachmentError && (
                  <div
                    role="alert"
                    data-testid="announcement-upload-error"
                    className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                    <span>{attachmentError}</span>
                  </div>
                )}

                {Array.isArray(formState.attachments) && formState.attachments.length > 0 && (
                  <div className="space-y-1.5">
                    {formState.attachments.map((att, idx) => (
                      <div
                        key={`${att.url}-${idx}`}
                        className="flex items-center justify-between gap-2 px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Paperclip className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                          <a
                            href={att.url}
                            target="_blank"
                            rel="noreferrer"
                            className="font-medium text-indigo-700 hover:underline truncate"
                          >
                            {att.name}
                          </a>
                          {att.fileSize > 0 && (
                            <span className="text-[11px] text-slate-400 shrink-0">
                              ({formatFileSize(att.fileSize)})
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveAttachment(idx)}
                          aria-label={`Xóa tệp ${att.name}`}
                          className="p-1 text-slate-400 hover:text-rose-600 rounded-lg"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Hẹn giờ gửi */}
              {(!editingItem || editingItem.status !== 'sent') && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Hẹn giờ gửi (chỉ cần điền nếu chọn Hẹn giờ)
                  </label>
                  <input
                    type="datetime-local"
                    value={formState.scheduledAt}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, scheduledAt: e.target.value }))
                    }
                    className="w-full sm:w-64 px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl"
                  />
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 px-5 py-3.5 bg-slate-50 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setIsComposeOpen(false)}
                className="px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-600 hover:bg-slate-200 rounded-xl"
              >
                Hủy
              </button>
              {(!editingItem || editingItem.status !== 'sent') && (
                <>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleSubmitCompose('draft')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 rounded-xl"
                  >
                    <FileText className="w-4 h-4" />
                    Lưu nháp
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleSubmitCompose('scheduled')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold bg-amber-600 text-white hover:bg-amber-700 rounded-xl"
                  >
                    <Clock className="w-4 h-4" />
                    Hẹn giờ gửi
                  </button>
                </>
              )}
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleSubmitCompose('sent')}
                data-testid="submit-send-announcement-btn"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold bg-indigo-600 text-white hover:bg-indigo-700 rounded-xl"
              >
                <Send className="w-4 h-4" />
                {editingItem?.status === 'sent' ? 'Lưu chỉnh sửa' : 'Gửi ngay'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL CHI TIẾT & THEO DÕI ĐÃ ĐỌC ==================== */}
      {(detailModal || loadingDetail) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
            {loadingDetail ? (
              <div className="p-10 flex justify-center">
                <LoadingSpinner text="Đang tải chi tiết thông báo..." />
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-200">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      {detailModal.isPinned && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                          <Pin className="w-3 h-3" /> Đã ghim
                        </span>
                      )}
                      {detailModal.priority === 'important' && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700">
                          Quan trọng
                        </span>
                      )}
                      {detailModal.editedAt && (
                        <span className="text-xs italic text-slate-400">(Đã chỉnh sửa)</span>
                      )}
                    </div>
                    <h2 className="text-base sm:text-lg font-bold text-slate-900">
                      {detailModal.title}
                    </h2>
                    <p className="text-xs text-slate-500">
                      Người gửi: <strong>{detailModal.sender?.fullName}</strong> ·{' '}
                      {formatDateTime(detailModal.sentAt || detailModal.createdAt)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDetailModal(null)}
                    className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-5 space-y-5">
                  <div className="text-sm text-slate-700 whitespace-pre-line leading-relaxed bg-slate-50 p-4 rounded-xl border border-slate-200">
                    {detailModal.content}
                  </div>

                  {detailModal.attachments?.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                        <Paperclip className="w-3.5 h-3.5" /> Tệp đính kèm
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {detailModal.attachments.map((att, idx) => (
                          <a
                            key={idx}
                            href={att.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            {att.name}
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Bảng theo dõi tỷ lệ đã xem dành cho người gửi / Admin */}
                  {recipientsData && (
                    <div className="space-y-3 pt-3 border-t border-slate-200">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                          <Users className="w-4 h-4 text-indigo-600" />
                          Trạng thái đã xem:{' '}
                          <span className="text-indigo-700">
                            {recipientsData.summary?.readCount ?? 0}/
                            {recipientsData.summary?.totalRecipients ?? 0} đã xem
                          </span>
                        </h3>
                        <div className="flex items-center gap-1.5">
                          {[
                            { key: 'all', label: 'Tất cả' },
                            { key: 'read', label: 'Đã đọc' },
                            { key: 'unread', label: 'Chưa đọc' },
                          ].map((st) => (
                            <button
                              key={st.key}
                              type="button"
                              onClick={() => {
                                setRecipientsStatus(st.key)
                                setRecipientsPage(1)
                                loadRecipients(detailModal._id, st.key, 1)
                              }}
                              className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                                recipientsStatus === st.key
                                  ? 'bg-slate-900 text-white'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {st.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="border border-slate-200 rounded-xl overflow-hidden">
                        <div className="overflow-x-auto">
                          <table className="w-full text-xs">
                            <thead className="bg-slate-50 text-slate-600">
                              <tr>
                                <th className="py-2 px-3 text-left">Người nhận</th>
                                <th className="py-2 px-3 text-left">Vai trò</th>
                                <th className="py-2 px-3 text-left">Trạng thái</th>
                                <th className="py-2 px-3 text-left">Thời điểm đọc</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {(recipientsData.recipients || []).map((r) => (
                                <tr key={r._id}>
                                  <td className="py-2 px-3 font-medium text-slate-800">
                                    {r.recipient?.fullName || 'Người dùng'}{' '}
                                    <span className="text-slate-400">({r.recipient?.userCode})</span>
                                  </td>
                                  <td className="py-2 px-3 text-slate-600">{r.recipient?.role}</td>
                                  <td className="py-2 px-3">
                                    <span
                                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                        r.isRead
                                          ? 'bg-emerald-50 text-emerald-700'
                                          : 'bg-slate-100 text-slate-600'
                                      }`}
                                    >
                                      {r.isRead ? 'Đã đọc' : 'Chưa đọc'}
                                    </span>
                                  </td>
                                  <td className="py-2 px-3 text-slate-500">
                                    {r.readAt ? formatDateTime(r.readAt) : '—'}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        <AdminPagination
                          page={recipientsData.pagination?.page || recipientsPage}
                          totalPages={recipientsData.pagination?.totalPages || 1}
                          total={recipientsData.pagination?.total || 0}
                          pageSize={recipientsData.pagination?.limit || 10}
                          onPageChange={(nextP) => {
                            setRecipientsPage(nextP)
                            loadRecipients(detailModal._id, recipientsStatus, nextP)
                          }}
                          itemLabel="người nhận"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default AnnouncementsPage

