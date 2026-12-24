import { useState, useEffect, useMemo } from 'react'
import {
  Calendar as CalendarIcon,
  GraduationCap,
  Users,
  Clock,
  BookOpen,
  Printer,
  RefreshCw,
  AlertCircle,
  Filter,
  Plus,
  Edit3,
  Move,
  AlertTriangle,
  X,
  Sparkles,
  Undo2,
  Loader2,
} from 'lucide-react'
import { useAuth } from '@/context/useAuth'
import { useToast } from '@/context/ToastContext'
import timetableApi from '@/api/timetableApi'
import academicApi from '@/api/academicApi'
import LoadingSpinner from '@/components/common/LoadingSpinner'
import WeekNavigator from './components/WeekNavigator'
import TimetableGrid from './components/TimetableGrid'
import TimetableSlotModal from './components/TimetableSlotModal'
import AutoGenerateTimetableModal from './components/AutoGenerateTimetableModal'
import { getWeekRange, groupSlotsToGrid } from './timetableUtils'

/* ============================================================================
   HẰNG SỐ MẶC ĐỊNH TRANG THỜI KHÓA BIỂU (Dễ dàng tùy chỉnh)
============================================================================ */
const DEFAULT_ACADEMIC_YEAR = '2025-2026'
const DEFAULT_SEMESTER = 'CaNam'

export const WeeklyTimetablePage = () => {
  const { user } = useAuth()
  const toast = useToast()
  const role = user?.role || 'student'
  const isTeacher = role === 'teacher'
  const isStudent = role === 'student'
  const isAdmin = role === 'admin'

  // State quản lý ngày mốc của tuần
  const [currentDate, setCurrentDate] = useState(() => new Date())

  // State bộ lọc năm học, học kỳ và làm nổi bật môn học
  const [academicYear, setAcademicYear] = useState(DEFAULT_ACADEMIC_YEAR)
  const [semester, setSemester] = useState(DEFAULT_SEMESTER)
  const [highlightSubjectCode, setHighlightSubjectCode] = useState('')

  // State danh sách và dữ liệu thời khóa biểu
  const [slots, setSlots] = useState([])
  const [metadata, setMetadata] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [reloadKey, setReloadKey] = useState(0)

  // State dành cho Admin: chọn xem theo Lớp hoặc Giáo viên + Chế độ chỉnh sửa / kéo thả
  const [adminViewMode, setAdminViewMode] = useState('class') // 'class' | 'teacher'
  const [classesList, setClassesList] = useState([])
  const [teachersList, setTeachersList] = useState([])
  const [assignmentsList, setAssignmentsList] = useState([])
  const [selectedClassId, setSelectedClassId] = useState('')
  const [selectedTeacherId, setSelectedTeacherId] = useState('')
  const [isEditMode, setIsEditMode] = useState(false)
  const [isMutating, setIsMutating] = useState(false)
  const [conflictAlert, setConflictAlert] = useState(null)
  const [lastAction, setLastAction] = useState(null) // Hỗ trợ Hoàn tác (Undo) thao tác kéo thả gần nhất

  // State Modal Thêm / Sửa tiết học
  const [slotModalState, setSlotModalState] = useState({
    isOpen: false,
    mode: 'create',
    slot: null,
    dayOfWeek: 2,
    period: 1,
  })
  const [isAutoGenOpen, setIsAutoGenOpen] = useState(false)

  // Tính toán khoảng ngày trong tuần
  const weekInfo = useMemo(() => {
    return getWeekRange(currentDate)
  }, [currentDate])

  const isCurrentWeek = useMemo(() => {
    const today = new Date()
    return today >= weekInfo.monday && today <= weekInfo.sunday
  }, [weekInfo])

  // Lấy danh sách lớp, giáo viên và phân công giảng dạy nếu là Admin
  useEffect(() => {
    if (!isAdmin) return
    let ignore = false

    const fetchAdminDropdowns = async () => {
      try {
        const [clsRes, tchRes, assignRes] = await Promise.all([
          academicApi.getClasses({ academicYear }),
          academicApi.getTeachers({ academicYear }),
          academicApi.getAssignments?.({ academicYear, semester }) || Promise.resolve({ data: [] }),
        ])
        const clsData = clsRes.data?.data || clsRes.data || []
        const tchData = tchRes.data?.data || tchRes.data || []
        const assignData = assignRes.data?.data || assignRes.data || []

        if (!ignore) {
          setClassesList(clsData)
          setTeachersList(tchData)
          setAssignmentsList(Array.isArray(assignData) ? assignData : [])

          setSelectedClassId((prev) => prev || (clsData.length > 0 ? clsData[0]._id : ''))
          setSelectedTeacherId((prev) => prev || (tchData.length > 0 ? tchData[0]._id : ''))
        }
      } catch (err) {
        if (!ignore) {
          console.error('Lỗi lấy danh sách Lớp/Giáo viên cho Admin:', err)
        }
      }
    }

    fetchAdminDropdowns()

    return () => {
      ignore = true
    }
  }, [isAdmin, academicYear, semester])

  // Lọc danh sách phân công phù hợp với Lớp hoặc Giáo viên đang chọn
  const filteredAssignments = useMemo(() => {
    if (!Array.isArray(assignmentsList)) return []
    return assignmentsList.filter((a) => {
      if (adminViewMode === 'class' && selectedClassId) {
        return String(a.class?._id || a.class) === String(selectedClassId)
      }
      if (adminViewMode === 'teacher' && selectedTeacherId) {
        return String(a.teacher?._id || a.teacher) === String(selectedTeacherId)
      }
      return true
    })
  }, [assignmentsList, adminViewMode, selectedClassId, selectedTeacherId])

  // Hàm tải dữ liệu thời khóa biểu
  useEffect(() => {
    let ignore = false

    const loadData = async () => {
      setLoading(true)
      setError(null)

      try {
        let res

        if (isStudent || isTeacher) {
          res = await timetableApi.getMySchedule({ academicYear, semester })
        } else if (isAdmin) {
          if (adminViewMode === 'class' && selectedClassId) {
            res = await timetableApi.getClassTimetable(selectedClassId, { academicYear, semester })
          } else if (adminViewMode === 'teacher' && selectedTeacherId) {
            res = await timetableApi.getTeacherTimetable(selectedTeacherId, {
              academicYear,
              semester,
            })
          } else {
            res = await timetableApi.getTimetables({ academicYear, semester })
          }
        }

        if (!ignore) {
          const resData = res?.data?.data || res?.data || {}
          const fetchedSlots =
            resData.slots || resData.list || (Array.isArray(resData) ? resData : [])

          setSlots(fetchedSlots)
          setMetadata({
            class: resData.class || null,
            teacher: resData.teacher || null,
            totalSlots:
              resData.totalSlots !== undefined ? resData.totalSlots : fetchedSlots.length,
            message: resData.message || null,
          })
        }
      } catch (err) {
        if (!ignore) {
          console.error('Lỗi khi tải thời khóa biểu:', err)
          const msg =
            err.response?.data?.message || err.message || 'Không thể tải thời khóa biểu tuần!'
          setError(msg)
          setSlots([])
        }
      } finally {
        if (!ignore) {
          setLoading(false)
        }
      }
    }

    loadData()

    return () => {
      ignore = true
    }
  }, [
    isStudent,
    isTeacher,
    isAdmin,
    adminViewMode,
    selectedClassId,
    selectedTeacherId,
    academicYear,
    semester,
    reloadKey,
  ])

  // Gom nhóm slots thành ma trận lưới 7x10
  const grid = useMemo(() => {
    return groupSlotsToGrid(slots)
  }, [slots])

  // Danh sách môn học đang có trong tuần để lọc/làm nổi bật nhanh
  const availableSubjects = useMemo(() => {
    const map = new Map()
    slots.forEach((s) => {
      const code = String(s.subject?.code || s.subject?.name || '')
      const name = s.subject?.name || code
      if (code && !map.has(code)) {
        map.set(code, { code, name })
      }
    })
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name))
  }, [slots])

  // Thống kê nhanh
  const stats = useMemo(() => {
    const uniqueSubjects = new Set()
    let morningCount = 0
    let afternoonCount = 0

    slots.forEach((s) => {
      if (s.subject?.name || s.subject) {
        uniqueSubjects.add(s.subject?.name || s.subject)
      }
      if (s.period <= 5) morningCount++
      else afternoonCount++
    })

    return {
      total: slots.length,
      subjectCount: uniqueSubjects.size,
      morningCount,
      afternoonCount,
    }
  }, [slots])

  const handlePrevWeek = () => {
    setCurrentDate((prev) => {
      const next = new Date(prev)
      next.setDate(next.getDate() - 7)
      return next
    })
  }

  const handleNextWeek = () => {
    setCurrentDate((prev) => {
      const next = new Date(prev)
      next.setDate(next.getDate() + 7)
      return next
    })
  }

  const handleCurrentWeek = () => {
    setCurrentDate(new Date())
  }

  const handlePrint = () => {
    window.print()
  }

  // Mở modal thêm tiết vào ô trống
  const handleOpenCreateModal = (dayOfWeek = 2, period = 1) => {
    setConflictAlert(null)
    setSlotModalState({
      isOpen: true,
      mode: 'create',
      slot: null,
      dayOfWeek,
      period,
    })
  }

  // Mở modal sửa/xóa tiết
  const handleOpenEditModal = (slot) => {
    setConflictAlert(null)
    setSlotModalState({
      isOpen: true,
      mode: 'edit',
      slot,
      dayOfWeek: slot.dayOfWeek,
      period: slot.period,
    })
  }

  // Xử lý kéo thả tiết sang ô trống (cập nhật tại chỗ, không load lại toàn bộ lưới)
  const handleMoveSlot = async (sourceSlot, targetDay, targetPeriod, precheckedConflict) => {
    if (isMutating) return
    setConflictAlert(null)
    if (precheckedConflict?.hasConflict) {
      setConflictAlert(precheckedConflict.message)
      toast.error(precheckedConflict.message)
      return
    }

    const prevSlots = slots
    setSlots((curr) =>
      curr.map((s) =>
        String(s._id) === String(sourceSlot._id)
          ? { ...s, dayOfWeek: targetDay, period: targetPeriod }
          : s
      )
    )
    setIsMutating(true)
    try {
      if (precheckedConflict === undefined) {
        const checkRes = await timetableApi.checkConflict({
          class: sourceSlot.class?._id || sourceSlot.class,
          teacher: sourceSlot.teacher?._id || sourceSlot.teacher,
          dayOfWeek: targetDay,
          period: targetPeriod,
          academicYear: sourceSlot.academicYear || academicYear,
          semester: sourceSlot.semester || semester,
          excludeId: sourceSlot._id,
        })
        const checkData = checkRes?.data?.data || checkRes?.data || {}
        if (checkData.hasConflict) {
          setSlots(prevSlots)
          setConflictAlert(checkData.message)
          toast.error(checkData.message)
          return
        }
      }

      const res = await timetableApi.updateTimetable(sourceSlot._id, {
        dayOfWeek: targetDay,
        period: targetPeriod,
      })
      const updatedSlot = res?.data?.data || res?.data
      if (updatedSlot && updatedSlot._id) {
        setSlots((curr) =>
          curr.map((s) => (String(s._id) === String(updatedSlot._id) ? updatedSlot : s))
        )
      }
      setLastAction({
        type: 'move',
        slotId: sourceSlot._id,
        fromDay: Number(sourceSlot.dayOfWeek),
        fromPeriod: Number(sourceSlot.period),
        label: `${sourceSlot.subject?.name || 'tiết học'} (${targetDay === 8 ? 'CN' : `T${targetDay}`}-Tiết ${targetPeriod})`,
      })
      toast.success(`Đã chuyển tiết sang ${targetDay === 8 ? 'Chủ Nhật' : `Thứ ${targetDay}`}, Tiết ${targetPeriod}`)
    } catch (err) {
      setSlots(prevSlots)
      const msg = err.response?.data?.message || err.message || 'Không thể di chuyển tiết học!'
      setConflictAlert(msg)
      toast.error(msg)
    } finally {
      setIsMutating(false)
    }
  }

  // Xử lý kéo thả hoán đổi 2 tiết học (cập nhật tại chỗ, không load lại toàn bộ lưới)
  const handleSwapSlots = async (sourceSlot, targetSlot, precheckedConflict) => {
    if (isMutating) return
    setConflictAlert(null)
    if (precheckedConflict?.hasConflict) {
      setConflictAlert(precheckedConflict.message)
      toast.error(precheckedConflict.message)
      return
    }

    const prevSlots = slots
    const sDay = Number(sourceSlot.dayOfWeek)
    const sPeriod = Number(sourceSlot.period)
    const tDay = Number(targetSlot.dayOfWeek)
    const tPeriod = Number(targetSlot.period)

    setSlots((curr) =>
      curr.map((s) => {
        if (String(s._id) === String(sourceSlot._id)) {
          return { ...s, dayOfWeek: tDay, period: tPeriod }
        }
        if (String(s._id) === String(targetSlot._id)) {
          return { ...s, dayOfWeek: sDay, period: sPeriod }
        }
        return s
      })
    )
    setIsMutating(true)
    try {
      const res = await timetableApi.swapTimetables({
        sourceId: sourceSlot._id,
        targetId: targetSlot._id,
      })
      const swapped = res?.data?.data || res?.data
      if (swapped?.source?._id && swapped?.target?._id) {
        setSlots((curr) =>
          curr.map((s) => {
            if (String(s._id) === String(swapped.source._id)) return swapped.source
            if (String(s._id) === String(swapped.target._id)) return swapped.target
            return s
          })
        )
      }
      setLastAction({
        type: 'swap',
        sourceId: sourceSlot._id,
        targetId: targetSlot._id,
        label: `${sourceSlot.subject?.name || 'Tiết 1'} ↔ ${targetSlot.subject?.name || 'Tiết 2'}`,
      })
      toast.success('Hoán đổi hai tiết học thành công!')
    } catch (err) {
      setSlots(prevSlots)
      const msg = err.response?.data?.message || err.message || 'Không thể hoán đổi tiết học!'
      setConflictAlert(msg)
      toast.error(msg)
    } finally {
      setIsMutating(false)
    }
  }

  // Hoàn tác thao tác kéo thả gần nhất (cập nhật tại chỗ, không load lại toàn bộ lưới)
  const handleUndoLastAction = async () => {
    if (!lastAction || isMutating) return
    setConflictAlert(null)
    const prevSlots = slots
    const action = lastAction

    if (action.type === 'move') {
      setSlots((curr) =>
        curr.map((s) =>
          String(s._id) === String(action.slotId)
            ? { ...s, dayOfWeek: action.fromDay, period: action.fromPeriod }
            : s
        )
      )
    } else if (action.type === 'swap') {
      const sSlot = prevSlots.find((s) => String(s._id) === String(action.sourceId))
      const tSlot = prevSlots.find((s) => String(s._id) === String(action.targetId))
      if (sSlot && tSlot) {
        setSlots((curr) =>
          curr.map((s) => {
            if (String(s._id) === String(sSlot._id)) {
              return { ...s, dayOfWeek: tSlot.dayOfWeek, period: tSlot.period }
            }
            if (String(s._id) === String(tSlot._id)) {
              return { ...s, dayOfWeek: sSlot.dayOfWeek, period: sSlot.period }
            }
            return s
          })
        )
      }
    }

    setIsMutating(true)
    try {
      if (action.type === 'move') {
        await timetableApi.updateTimetable(action.slotId, {
          dayOfWeek: action.fromDay,
          period: action.fromPeriod,
        })
      } else if (action.type === 'swap') {
        await timetableApi.swapTimetables({
          sourceId: action.sourceId,
          targetId: action.targetId,
        })
      }
      toast.success('Đã hoàn tác thao tác kéo thả!')
      setLastAction(null)
    } catch (err) {
      setSlots(prevSlots)
      const msg = err.response?.data?.message || err.message || 'Không thể hoàn tác thao tác!'
      setConflictAlert(msg)
      toast.error(msg)
    } finally {
      setIsMutating(false)
    }
  }

  // Xóa nhanh 1 tiết học trực tiếp từ thẻ trên lưới (cập nhật tại chỗ)
  const handleQuickDeleteSlot = async (slot) => {
    if (!slot?._id || isMutating) return
    const confirmed = window.confirm(
      `Bạn có chắc muốn xóa tiết "${slot.subject?.name || 'Môn học'}" (${slot.dayOfWeek === 8 ? 'Chủ Nhật' : `Thứ ${slot.dayOfWeek}`}, Tiết ${slot.period})?`
    )
    if (!confirmed) return

    const prevSlots = slots
    setConflictAlert(null)
    setSlots((curr) => curr.filter((s) => String(s._id) !== String(slot._id)))
    setIsMutating(true)
    try {
      await timetableApi.deleteTimetable(slot._id)
      toast.success('Đã xóa tiết học khỏi thời khóa biểu!')
      setLastAction(null)
    } catch (err) {
      setSlots(prevSlots)
      const msg = err.response?.data?.message || err.message || 'Không thể xóa tiết học!'
      setConflictAlert(msg)
      toast.error(msg)
    } finally {
      setIsMutating(false)
    }
  }

  // Tiêu đề trang động theo vai trò
  const pageTitle = useMemo(() => {
    if (isStudent) {
      const className = metadata?.class?.name || user?.className || 'của lớp'
      return `Thời khóa biểu lớp ${className}`
    }
    if (isTeacher) {
      const teacherName = metadata?.teacher?.fullName || user?.fullName || ''
      return `Lịch giảng dạy ${teacherName ? `- ${teacherName}` : ''}`
    }
    if (isAdmin) {
      if (adminViewMode === 'class') {
        const cls = classesList.find((c) => c._id === selectedClassId)
        return `Thời khóa biểu lớp ${cls?.name || ''}`
      } else {
        const tch = teachersList.find((t) => t._id === selectedTeacherId)
        return `Lịch giảng dạy giáo viên ${tch?.fullName || ''}`
      }
    }
    return 'Thời khóa biểu tuần'
  }, [
    isStudent,
    isTeacher,
    isAdmin,
    adminViewMode,
    metadata,
    user,
    classesList,
    teachersList,
    selectedClassId,
    selectedTeacherId,
  ])

  const canEditGrid = isAdmin && isEditMode

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-blue-100/80 text-blue-700 rounded-xl">
              <CalendarIcon className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl md:text-2xl font-bold text-slate-900 tracking-tight">
                {pageTitle}
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                {isStudent && 'Xem lịch học các môn theo từng tiết và ngày trong tuần'}
                {isTeacher && 'Xem chi tiết các tiết phân công giảng dạy tại các lớp'}
                {isAdmin &&
                  (isEditMode
                    ? 'Kéo thả tiết học để di chuyển/hoán đổi hoặc nhấp vào ô để thêm/sửa'
                    : 'Xem và quản lý thời khóa biểu theo từng lớp hoặc giáo viên')}
              </p>
            </div>
          </div>
        </div>

        {/* Actions Button */}
        <div className="flex items-center flex-wrap gap-2 shrink-0">
          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => setIsAutoGenOpen(true)}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Tạo TKB tự động</span>
              </button>

              <button
                type="button"
                onClick={() => handleOpenCreateModal(2, 1)}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm tiết</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsEditMode((prev) => !prev)
                  setConflictAlert(null)
                }}
                aria-pressed={isEditMode}
                className={`flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border shadow-xs transition-colors ${
                  isEditMode
                    ? 'bg-blue-600 text-white border-blue-600 hover:bg-blue-700'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>{isEditMode ? 'Đang bật Kéo thả / Sửa' : 'Sắp xếp (Kéo thả)'}</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 shadow-xs transition-colors"
            title="Làm mới dữ liệu"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-xl hover:bg-blue-100 shadow-xs transition-colors"
            title="In thời khóa biểu"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>In TKB</span>
          </button>
        </div>
      </div>

      {/* Hướng dẫn chế độ kéo thả cho Admin */}
      {canEditGrid && (
        <div className="bg-blue-50 border border-blue-200 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-blue-900">
          <div className="flex items-center gap-2.5">
            {isMutating ? (
              <Loader2 className="w-4 h-4 text-blue-600 animate-spin shrink-0" />
            ) : (
              <Move className="w-4 h-4 text-blue-600 shrink-0" />
            )}
            <span>
              {isMutating ? (
                <strong>Đang cập nhật thời khóa biểu...</strong>
              ) : (
                <>
                  <strong>Chế độ sắp xếp đang bật:</strong> Kéo thả bất kỳ thẻ nào để di chuyển sang ô trống hoặc hoán đổi hai tiết; rê chuột để Sửa/Xóa nhanh.
                </>
              )}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {lastAction && (
              <button
                type="button"
                onClick={handleUndoLastAction}
                disabled={isMutating}
                className="flex items-center gap-1 px-2.5 py-1 bg-amber-50 border border-amber-300 rounded-lg font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                title={`Hoàn tác: ${lastAction.label}`}
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>Hoàn tác</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setIsEditMode(false)
                setLastAction(null)
              }}
              className="px-2.5 py-1 bg-white border border-blue-200 rounded-lg font-semibold text-blue-700 hover:bg-blue-100"
            >
              Hoàn tất
            </button>
          </div>
        </div>
      )}

      {/* Cảnh báo xung đột khi kéo thả */}
      {conflictAlert && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-2xl px-4 py-3 flex items-start justify-between gap-3 text-xs text-red-800 shadow-xs"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Không thể sắp xếp do trùng tiết!</p>
              <p className="mt-0.5">{conflictAlert}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setConflictAlert(null)}
            aria-label="Đóng cảnh báo"
            className="p-1 text-red-500 hover:text-red-700 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Admin Mode Switcher & Selectors */}
      {isAdmin && (
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-slate-500" />
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Chế độ xem Admin:
              </span>
              <div className="inline-flex rounded-xl p-1 bg-slate-100 border border-slate-200 text-xs">
                <button
                  type="button"
                  onClick={() => setAdminViewMode('class')}
                  className={`px-3 py-1 rounded-lg font-semibold transition-all ${
                    adminViewMode === 'class'
                      ? 'bg-white text-blue-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Theo Lớp học
                </button>
                <button
                  type="button"
                  onClick={() => setAdminViewMode('teacher')}
                  className={`px-3 py-1 rounded-lg font-semibold transition-all ${
                    adminViewMode === 'teacher'
                      ? 'bg-white text-blue-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Theo Giáo viên
                </button>
              </div>
            </div>

            {/* Dropdown Lớp hoặc Giáo viên */}
            {adminViewMode === 'class' ? (
              <div className="flex items-center gap-2 text-xs">
                <label htmlFor="admin-class-select" className="font-medium text-slate-600">
                  Chọn Lớp:
                </label>
                <select
                  id="admin-class-select"
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="bg-slate-50 border border-slate-200 text-slate-800 font-semibold rounded-xl px-3 py-1.5 focus:ring-2 focus:ring-blue-500 text-xs min-w-36"
                >
                  {classesList.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.name} ({c.academicYear})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-xs">
                <label htmlFor="admin-teacher-select" className="font-medium text-slate-600">
                  Chọn Giáo viên:
                </label>
                <select
                  id="admin-teacher-select"
                  value={selectedTeacherId}
                  onChange={(e) => setSelectedTeacherId(e.target.value)}
                  className="bg-slate-50 border border-slate-200 text-slate-800 font-semibold rounded-xl px-3 py-1.5 focus:ring-2 focus:ring-blue-500 text-xs min-w-44"
                >
                  {teachersList.map((t) => (
                    <option key={t._id} value={t._id}>
                      {t.fullName} ({t.userCode})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Week Navigator */}
      <WeekNavigator
        weekRangeText={weekInfo.weekRangeText}
        onPrevWeek={handlePrevWeek}
        onNextWeek={handleNextWeek}
        onCurrentWeek={handleCurrentWeek}
        isCurrentWeek={isCurrentWeek}
        academicYear={academicYear}
        onAcademicYearChange={setAcademicYear}
        semester={semester}
        onSemesterChange={setSemester}
      />

      {/* Quick Statistics Banner */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200/90 shadow-xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] text-slate-500 font-medium">Tổng số tiết/tuần</p>
            <p className="text-base font-extrabold text-slate-900">{stats.total} tiết</p>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-slate-200/90 shadow-xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold shrink-0">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] text-slate-500 font-medium">Số môn học</p>
            <p className="text-base font-extrabold text-slate-900">{stats.subjectCount} môn</p>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-slate-200/90 shadow-xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold shrink-0">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] text-slate-500 font-medium">Tiết Buổi sáng</p>
            <p className="text-base font-extrabold text-slate-900">{stats.morningCount} tiết</p>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-slate-200/90 shadow-xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] text-slate-500 font-medium">Tiết Buổi chiều</p>
            <p className="text-base font-extrabold text-slate-900">{stats.afternoonCount} tiết</p>
          </div>
        </div>
      </div>

      {/* Main Content Area: Loading / Error / Empty / Grid */}
      {loading ? (
        <div className="bg-white p-12 rounded-2xl border border-slate-200 shadow-xs flex flex-col items-center justify-center">
          <LoadingSpinner message="Đang tải thời khóa biểu tuần..." />
        </div>
      ) : error ? (
        <div className="p-6 bg-red-50 border border-red-200 rounded-2xl text-red-700 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div>
            <h4 className="font-bold text-sm">Không thể tải thời khóa biểu</h4>
            <p className="text-xs mt-1 text-red-600">{error}</p>
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              className="mt-3 px-3 py-1.5 bg-red-600 text-white rounded-xl text-xs font-semibold hover:bg-red-700 transition-colors"
            >
              Thử lại
            </button>
          </div>
        </div>
      ) : metadata?.message && slots.length === 0 && !canEditGrid ? (
        <div className="p-8 bg-amber-50 border border-amber-200 rounded-2xl text-center">
          <AlertCircle className="w-8 h-8 text-amber-600 mx-auto mb-2" />
          <h4 className="font-bold text-sm text-amber-900">Thông báo thời khóa biểu</h4>
          <p className="text-xs text-amber-700 mt-1">{metadata.message}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {availableSubjects.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <label htmlFor="highlight-subject-select" className="font-semibold text-slate-600">
                  Làm nổi bật môn học:
                </label>
                <select
                  id="highlight-subject-select"
                  value={highlightSubjectCode}
                  onChange={(e) => setHighlightSubjectCode(e.target.value)}
                  className="bg-white border border-slate-200 text-slate-800 font-medium rounded-xl px-3 py-1.5 focus:ring-2 focus:ring-blue-500 text-xs"
                >
                  <option value="">Tất cả các môn</option>
                  {availableSubjects.map((sub) => (
                    <option key={sub.code} value={sub.code}>
                      {sub.name}
                    </option>
                  ))}
                </select>
                {highlightSubjectCode && (
                  <button
                    type="button"
                    onClick={() => setHighlightSubjectCode('')}
                    className="text-blue-600 hover:underline font-medium"
                  >
                    Bỏ lọc
                  </button>
                )}
              </div>
            </div>
          )}

          <TimetableGrid
            days={weekInfo.days}
            grid={grid}
            isTeacherView={isTeacher}
            isStudentView={isStudent}
            isEditable={canEditGrid}
            isBusy={isMutating}
            academicYear={academicYear}
            semester={semester}
            highlightSubjectCode={highlightSubjectCode}
            onEmptyCellClick={canEditGrid ? handleOpenCreateModal : undefined}
            onEditSlotClick={isAdmin ? handleOpenEditModal : undefined}
            onDeleteSlotClick={canEditGrid ? handleQuickDeleteSlot : undefined}
            onMoveSlot={canEditGrid ? handleMoveSlot : undefined}
            onSwapSlots={canEditGrid ? handleSwapSlots : undefined}
          />
        </div>
      )}

      {/* Modal Thêm / Sửa / Xóa tiết (Admin) */}
      {isAdmin && (
        <>
          <TimetableSlotModal
            isOpen={slotModalState.isOpen}
            mode={slotModalState.mode}
            slot={slotModalState.slot}
            initialDayOfWeek={slotModalState.dayOfWeek}
            initialPeriod={slotModalState.period}
            academicYear={academicYear}
            semester={semester}
            assignments={filteredAssignments.length > 0 ? filteredAssignments : assignmentsList}
            defaultClassId={adminViewMode === 'class' ? selectedClassId : ''}
            defaultTeacherId={adminViewMode === 'teacher' ? selectedTeacherId : ''}
            onClose={() => setSlotModalState((prev) => ({ ...prev, isOpen: false }))}
            onSaved={(msg, change) => {
              toast.success(msg)
              if (change?.action === 'create' && change.slot?._id) {
                setSlots((curr) => [...curr, change.slot])
              } else if (change?.action === 'update' && change.slot?._id) {
                setSlots((curr) =>
                  curr.map((s) =>
                    String(s._id) === String(change.slot._id) ? change.slot : s
                  )
                )
              } else if (change?.action === 'delete' && change.deletedId) {
                setSlots((curr) =>
                  curr.filter((s) => String(s._id) !== String(change.deletedId))
                )
              } else {
                setReloadKey((k) => k + 1)
              }
            }}
          />

          <AutoGenerateTimetableModal
            isOpen={isAutoGenOpen}
            academicYear={academicYear}
            semester={semester}
            selectedClass={classesList.find((c) => c._id === selectedClassId) || null}
            onClose={() => setIsAutoGenOpen(false)}
            onGenerated={(data) => {
              toast.success(
                `Đã tạo tự động ${data.totalScheduled || 0} tiết thời khóa biểu!`
              )
              setReloadKey((k) => k + 1)
            }}
          />
        </>
      )}
    </div>
  )
}

export default WeeklyTimetablePage
