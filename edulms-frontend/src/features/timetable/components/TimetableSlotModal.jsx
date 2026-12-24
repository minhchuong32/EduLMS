import { useState, useEffect, useMemo } from 'react'
import {
  X,
  AlertTriangle,
  CheckCircle2,
  Trash2,
  Save,
  Plus,
  Loader2,
  BookOpen,
} from 'lucide-react'
import timetableApi from '@/api/timetableApi'
import { DAYS_OF_WEEK_CONFIG, PERIODS_CONFIG } from '../timetableUtils'

/**
 * Form bên trong Modal Thêm / Chỉnh sửa / Xóa một tiết Thời khóa biểu (chỉ Admin)
 * - Tự động kiểm tra xung đột thời gian thực (check-conflict) khi thay đổi phân công, thứ, tiết
 * - Hiển thị cảnh báo rõ ràng khi trùng tiết Giáo viên hoặc Lớp học
 */
const TimetableSlotModalContent = ({
  mode = 'create',
  slot = null,
  initialDayOfWeek = 2,
  initialPeriod = 1,
  academicYear = '2025-2026',
  semester = 'CaNam',
  assignments = [],
  defaultClassId = '',
  defaultTeacherId = '',
  onClose,
  onSaved,
}) => {
  const initialAssignment = useMemo(() => {
    if (mode === 'edit' && slot) {
      return null
    }
    return (
      assignments.find((a) => {
        if (defaultClassId && String(a.class?._id || a.class) !== String(defaultClassId)) {
          return false
        }
        if (defaultTeacherId && String(a.teacher?._id || a.teacher) !== String(defaultTeacherId)) {
          return false
        }
        return true
      }) ||
      assignments[0] ||
      null
    )
  }, [mode, slot, assignments, defaultClassId, defaultTeacherId])

  const [selectedAssignmentId, setSelectedAssignmentId] = useState(() => {
    if (mode === 'edit' && slot) {
      return slot.teachingAssignment?._id || slot.teachingAssignment || ''
    }
    return initialAssignment?._id || ''
  })
  const [dayOfWeek, setDayOfWeek] = useState(() =>
    mode === 'edit' && slot ? Number(slot.dayOfWeek) || 2 : Number(initialDayOfWeek) || 2
  )
  const [period, setPeriod] = useState(() =>
    mode === 'edit' && slot ? Number(slot.period) || 1 : Number(initialPeriod) || 1
  )
  const [room, setRoom] = useState(() =>
    mode === 'edit' && slot
      ? slot.room || slot.class?.room || ''
      : initialAssignment?.class?.room || ''
  )
  const [note, setNote] = useState(() => (mode === 'edit' && slot ? slot.note || '' : ''))

  const [conflictStatus, setConflictStatus] = useState(null) // null | { checking, hasConflict, message, type }
  const [submitting, setSubmitting] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [errorMsg, setErrorMsg] = useState(null)

  const selectedAssignment = useMemo(() => {
    return assignments.find((a) => String(a._id) === String(selectedAssignmentId)) || null
  }, [assignments, selectedAssignmentId])

  const targetClassId =
    selectedAssignment?.class?._id || selectedAssignment?.class || slot?.class?._id || slot?.class
  const targetTeacherId =
    selectedAssignment?.teacher?._id ||
    selectedAssignment?.teacher ||
    slot?.teacher?._id ||
    slot?.teacher

  // Kiểm tra xung đột tự động mỗi khi thay đổi phân công, thứ, tiết
  useEffect(() => {
    if (!targetClassId || !targetTeacherId || !dayOfWeek || !period) {
      return undefined
    }

    let cancelled = false
    const timer = setTimeout(async () => {
      setConflictStatus({ checking: true, hasConflict: false, message: '' })
      try {
        const res = await timetableApi.checkConflict({
          class: targetClassId,
          teacher: targetTeacherId,
          dayOfWeek: Number(dayOfWeek),
          period: Number(period),
          academicYear,
          semester,
          excludeId: mode === 'edit' && slot?._id ? slot._id : undefined,
        })
        if (!cancelled) {
          const data = res?.data?.data || res?.data || {}
          setConflictStatus({
            checking: false,
            hasConflict: Boolean(data.hasConflict),
            type: data.type || null,
            message: data.message || '',
          })
        }
      } catch {
        if (!cancelled) {
          setConflictStatus(null)
        }
      }
    }, 150)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [mode, slot, targetClassId, targetTeacherId, dayOfWeek, period, academicYear, semester])

  const handleAssignmentChange = (assignmentId) => {
    setSelectedAssignmentId(assignmentId)
    const found = assignments.find((a) => String(a._id) === String(assignmentId))
    if (found?.class?.room && !room) {
      setRoom(found.class.room)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setErrorMsg(null)

    if (!selectedAssignment && mode === 'create') {
      setErrorMsg('Vui lòng chọn phân công giảng dạy (Môn học - Giáo viên - Lớp)!')
      return
    }

    if (conflictStatus?.hasConflict) {
      setErrorMsg(conflictStatus.message || 'Phát hiện trùng tiết, không thể lưu!')
      return
    }

    setSubmitting(true)
    try {
      const payload = {
        teachingAssignment: selectedAssignmentId || undefined,
        class: targetClassId,
        subject:
          selectedAssignment?.subject?._id ||
          selectedAssignment?.subject ||
          slot?.subject?._id ||
          slot?.subject,
        teacher: targetTeacherId,
        dayOfWeek: Number(dayOfWeek),
        period: Number(period),
        academicYear,
        semester,
        room: room.trim(),
        note: note.trim(),
      }

      let savedSlot = null
      if (mode === 'edit' && slot?._id) {
        const res = await timetableApi.updateTimetable(slot._id, payload)
        savedSlot = res?.data?.data || res?.data || { ...slot, ...payload }
      } else {
        const res = await timetableApi.createTimetable(payload)
        savedSlot = res?.data?.data || res?.data || null
      }

      onSaved?.(
        mode === 'edit' ? 'Cập nhật tiết học thành công!' : 'Thêm tiết học thành công!',
        { action: mode === 'edit' ? 'update' : 'create', slot: savedSlot }
      )
      onClose?.()
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        err.message ||
        'Không thể lưu tiết thời khóa biểu!'
      setErrorMsg(msg)
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async () => {
    if (!slot?._id) return
    setErrorMsg(null)
    setDeleting(true)
    try {
      await timetableApi.deleteTimetable(slot._id)
      onSaved?.('Đã xóa tiết học khỏi thời khóa biểu!', { action: 'delete', deletedId: slot._id })
      onClose?.()
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        err.message ||
        'Không thể xóa tiết thời khóa biểu!'
      setErrorMsg(msg)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3.5 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-blue-50 text-blue-600">
              {mode === 'edit' ? <BookOpen className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            </div>
            <h3 className="text-base font-bold text-slate-900">
              {mode === 'edit' ? 'Chỉnh sửa tiết học' : 'Thêm tiết vào Thời khóa biểu'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4 text-xs">
          {/* Chọn phân công giảng dạy */}
          <div>
            <label
              htmlFor="timetable-assignment-select"
              className="block font-semibold text-slate-700 mb-1"
            >
              Phân công giảng dạy (Lớp - Môn - Giáo viên) <span className="text-red-500">*</span>
            </label>
            <select
              id="timetable-assignment-select"
              value={selectedAssignmentId}
              onChange={(e) => handleAssignmentChange(e.target.value)}
              disabled={assignments.length === 0}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
            >
              {assignments.length === 0 ? (
                <option value="">Chưa có phân công giảng dạy nào phù hợp</option>
              ) : (
                assignments.map((a) => (
                  <option key={a._id} value={a._id}>
                    {a.class?.name || 'Lớp'} — {a.subject?.name || 'Môn'} (GV: {a.teacher?.fullName || 'Chưa rõ'})
                  </option>
                ))
              )}
            </select>
          </div>

          {/* Thứ và Tiết học */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="timetable-day-select"
                className="block font-semibold text-slate-700 mb-1"
              >
                Thứ trong tuần
              </label>
              <select
                id="timetable-day-select"
                value={dayOfWeek}
                onChange={(e) => setDayOfWeek(Number(e.target.value))}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
              >
                {DAYS_OF_WEEK_CONFIG.map((d) => (
                  <option key={d.dayOfWeek} value={d.dayOfWeek}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="timetable-period-select"
                className="block font-semibold text-slate-700 mb-1"
              >
                Tiết học
              </label>
              <select
                id="timetable-period-select"
                value={period}
                onChange={(e) => setPeriod(Number(e.target.value))}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
              >
                {PERIODS_CONFIG.map((p) => (
                  <option key={p.period} value={p.period}>
                    {p.name} ({p.timeRange})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Phòng học & Ghi chú */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="timetable-room-input"
                className="block font-semibold text-slate-700 mb-1"
              >
                Phòng học
              </label>
              <input
                id="timetable-room-input"
                type="text"
                value={room}
                onChange={(e) => setRoom(e.target.value)}
                placeholder="VD: P101, Lab Lý..."
                className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label
                htmlFor="timetable-note-input"
                className="block font-semibold text-slate-700 mb-1"
              >
                Ghi chú
              </label>
              <input
                id="timetable-note-input"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="VD: Thực hành, kiểm tra..."
                className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
              />
            </div>
          </div>

          {/* Trạng thái kiểm tra trùng tiết real-time */}
          {conflictStatus && (
            <div
              role={conflictStatus.hasConflict ? 'alert' : 'status'}
              className={`p-3 rounded-xl border flex items-start gap-2.5 ${
                conflictStatus.checking
                  ? 'bg-slate-50 border-slate-200 text-slate-600'
                  : conflictStatus.hasConflict
                    ? 'bg-red-50 border-red-200 text-red-800'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
            >
              {conflictStatus.checking ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0 mt-0.5" />
              ) : conflictStatus.hasConflict ? (
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              )}
              <div className="leading-relaxed">
                {conflictStatus.checking ? (
                  <span>Đang kiểm tra xung đột lịch...</span>
                ) : conflictStatus.hasConflict ? (
                  <div>
                    <p className="font-bold">Cảnh báo trùng tiết!</p>
                    <p className="mt-0.5">{conflictStatus.message}</p>
                  </div>
                ) : (
                  <span className="font-medium">Lịch hợp lệ, không bị trùng giáo viên hoặc lớp học.</span>
                )}
              </div>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span className="font-medium">{errorMsg}</span>
            </div>
          )}

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
            {mode === 'edit' && slot?._id ? (
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting || submitting}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 border border-red-200 rounded-xl transition-colors disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{deleting ? 'Đang xóa...' : 'Xóa tiết'}</span>
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={
                  submitting ||
                  deleting ||
                  conflictStatus?.checking ||
                  conflictStatus?.hasConflict ||
                  (mode === 'create' && assignments.length === 0)
                }
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors shadow-xs disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{submitting ? 'Đang lưu...' : mode === 'edit' ? 'Lưu thay đổi' : 'Thêm tiết'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}

export const TimetableSlotModal = ({ isOpen, ...props }) => {
  if (!isOpen) return null
  const key = `${props.mode}-${props.slot?._id || 'new'}-${props.initialDayOfWeek}-${props.initialPeriod}`
  return <TimetableSlotModalContent key={key} {...props} />
}

export default TimetableSlotModal
