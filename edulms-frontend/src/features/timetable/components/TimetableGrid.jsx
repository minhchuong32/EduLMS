import { useState, useRef, useCallback } from 'react'
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  pointerWithin,
  closestCenter,
} from '@dnd-kit/core'
import { Sun, Moon, ArrowRightLeft, Info, X, AlertTriangle, Edit3, Loader2 } from 'lucide-react'
import TimetableSlot from './TimetableSlot'
import { PERIODS_CONFIG, getSubjectColor } from '../timetableUtils'
import timetableApi from '@/api/timetableApi'

/* ============================================================================
   HẰNG SỐ CẤU HÌNH KÉO THẢ (DRAG & DROP)
============================================================================ */
const DRAG_ACTIVATION_DISTANCE = 6 // Khoảng cách px tối thiểu để kích hoạt kéo (nhấn nhẹ vẫn là click)

/**
 * Thuật toán phát hiện va chạm ưu tiên ô con trỏ đang trỏ vào, fallback về ô gần nhất
 * giúp thao tác kéo thả giữa các ô sát nhau chính xác hơn
 */
const gridCollisionDetection = (args) => {
  const pointerCollisions = pointerWithin(args)
  if (pointerCollisions.length > 0) {
    return pointerCollisions
  }
  return closestCenter(args)
}

/**
 * Component Bảng lưới Thời khóa biểu 7 ngày x 10 tiết học
 * - Buổi sáng: đủ 5 tiết (Tiết 1-5)
 * - Buổi chiều: đủ 5 tiết (Tiết 6-10)
 * - Hỗ trợ Drag & Drop (chế độ Admin) với collision detection chính xác,
 *   kiểm tra trùng lịch tức thời + xác thực backend và thao tác Sửa/Xóa nhanh
 */
export const TimetableGrid = ({
  days = [],
  grid = {},
  isTeacherView = false,
  isStudentView = false,
  isEditable = false,
  isBusy = false,
  academicYear = '2025-2026',
  semester = 'CaNam',
  highlightSubjectCode = '',
  onEmptyCellClick,
  onEditSlotClick,
  onDeleteSlotClick,
  onMoveSlot,
  onSwapSlots,
}) => {
  const [selectedSlot, setSelectedSlot] = useState(null)
  const [activeSlot, setActiveSlot] = useState(null)
  const [overTarget, setOverTarget] = useState(null) // { cellId, dayOfWeek, period, conflict, checking }
  const conflictCacheRef = useRef(new Map())
  const latestOverRef = useRef(null)

  const canDrag = isEditable && !isBusy

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: DRAG_ACTIVATION_DISTANCE },
    }),
    useSensor(KeyboardSensor)
  )

  const morningPeriods = PERIODS_CONFIG.filter((p) => p.session === 'morning')
  const afternoonPeriods = PERIODS_CONFIG.filter((p) => p.session === 'afternoon')

  const handleSlotClick = (slot) => {
    if (isEditable && onEditSlotClick) {
      onEditSlotClick(slot)
      return
    }
    setSelectedSlot(slot)
  }

  // Kiểm tra xung đột sơ bộ ngay trên dữ liệu lưới đang hiển thị (không cần chờ API)
  const checkLocalConflict = useCallback(
    (sourceSlot, targetDay, targetPeriod, targetSlot) => {
      if (!sourceSlot) return null
      const sourceTeacherId = String(sourceSlot.teacher?._id || sourceSlot.teacher || '')
      const sourceClassId = String(sourceSlot.class?._id || sourceSlot.class || '')
      const existingAtTarget = grid[targetDay]?.[targetPeriod]

      // Khi kéo sang ô trống, kiểm tra có tiết nào khác của cùng GV/lớp ở ô đích không
      if (!targetSlot && existingAtTarget && String(existingAtTarget._id) !== String(sourceSlot._id)) {
        const existingTeacherId = String(
          existingAtTarget.teacher?._id || existingAtTarget.teacher || ''
        )
        const existingClassId = String(existingAtTarget.class?._id || existingAtTarget.class || '')
        if (sourceTeacherId && existingTeacherId === sourceTeacherId) {
          return {
            hasConflict: true,
            type: 'TEACHER_PERIOD_CONFLICT',
            message: `Giáo viên ${sourceSlot.teacher?.fullName || ''} đã có tiết dạy tại ô này!`,
          }
        }
        if (sourceClassId && existingClassId === sourceClassId) {
          return {
            hasConflict: true,
            type: 'CLASS_PERIOD_CONFLICT',
            message: `Lớp ${sourceSlot.class?.name || ''} đã có tiết học tại ô này!`,
          }
        }
      }
      return null
    },
    [grid]
  )

  const checkHoverConflict = async (sourceSlot, targetDay, targetPeriod, targetSlot) => {
    const cacheKey = `${sourceSlot._id}-${targetDay}-${targetPeriod}-${targetSlot?._id || 'empty'}`
    if (conflictCacheRef.current.has(cacheKey)) {
      return conflictCacheRef.current.get(cacheKey)
    }

    try {
      const res = await timetableApi.checkConflict({
        class: sourceSlot.class?._id || sourceSlot.class,
        teacher: sourceSlot.teacher?._id || sourceSlot.teacher,
        dayOfWeek: Number(targetDay),
        period: Number(targetPeriod),
        academicYear: sourceSlot.academicYear || academicYear,
        semester: sourceSlot.semester || semester,
        excludeIds: targetSlot?._id ? [sourceSlot._id, targetSlot._id] : [sourceSlot._id],
      })
      let result = res?.data?.data || res?.data || { hasConflict: false }

      // Nếu thả vào ô đã có tiết (hoán đổi), kiểm tra thêm chiều ngược lại
      if (!result.hasConflict && targetSlot?._id) {
        const revRes = await timetableApi.checkConflict({
          class: targetSlot.class?._id || targetSlot.class,
          teacher: targetSlot.teacher?._id || targetSlot.teacher,
          dayOfWeek: Number(sourceSlot.dayOfWeek),
          period: Number(sourceSlot.period),
          academicYear: targetSlot.academicYear || academicYear,
          semester: targetSlot.semester || semester,
          excludeIds: [sourceSlot._id, targetSlot._id],
        })
        const revData = revRes?.data?.data || revRes?.data || { hasConflict: false }
        if (revData.hasConflict) {
          result = revData
        }
      }

      conflictCacheRef.current.set(cacheKey, result)
      return result
    } catch {
      return { hasConflict: false }
    }
  }

  const handleDragStart = (event) => {
    if (!canDrag) return
    const sourceSlot = event.active?.data?.current?.slot || null
    setActiveSlot(sourceSlot)
    setOverTarget(null)
    latestOverRef.current = null
    conflictCacheRef.current.clear()
  }

  const handleDragOver = async (event) => {
    if (!canDrag || !activeSlot) return
    const over = event.over
    if (!over) {
      latestOverRef.current = null
      setOverTarget(null)
      return
    }

    const targetData = over.data?.current
    if (!targetData) return

    const { dayOfWeek, period, slot: targetSlot } = targetData
    if (
      Number(dayOfWeek) === Number(activeSlot.dayOfWeek) &&
      Number(period) === Number(activeSlot.period)
    ) {
      latestOverRef.current = null
      setOverTarget(null)
      return
    }

    const cellId = String(over.id)
    if (latestOverRef.current?.cellId !== cellId) {
      const localConflict = checkLocalConflict(activeSlot, dayOfWeek, period, targetSlot)
      const next = {
        cellId,
        dayOfWeek,
        period,
        conflict: localConflict,
        checking: !localConflict,
      }
      latestOverRef.current = next
      setOverTarget(next)
    }

    const conflict = await checkHoverConflict(activeSlot, dayOfWeek, period, targetSlot)
    if (latestOverRef.current?.cellId === cellId) {
      const updated = { cellId, dayOfWeek, period, conflict, checking: false }
      latestOverRef.current = updated
      setOverTarget(updated)
    }
  }

  const handleDragEnd = async (event) => {
    const sourceSlot = event.active?.data?.current?.slot
    const targetData = event.over?.data?.current
    const overId = event.over?.id ? String(event.over.id) : null
    const currentConflict =
      latestOverRef.current?.cellId === overId && !latestOverRef.current?.checking
        ? latestOverRef.current?.conflict
        : undefined

    setActiveSlot(null)
    setOverTarget(null)
    latestOverRef.current = null

    if (!canDrag || !sourceSlot || !targetData) return

    const targetDay = Number(targetData.dayOfWeek)
    const targetPeriod = Number(targetData.period)
    const targetSlot = targetData.slot

    if (
      targetDay === Number(sourceSlot.dayOfWeek) &&
      targetPeriod === Number(sourceSlot.period)
    ) {
      return
    }

    if (targetSlot && String(targetSlot._id) !== String(sourceSlot._id)) {
      await onSwapSlots?.(sourceSlot, targetSlot, currentConflict)
    } else {
      await onMoveSlot?.(sourceSlot, targetDay, targetPeriod, currentConflict)
    }
  }

  const handleDragCancel = () => {
    setActiveSlot(null)
    setOverTarget(null)
    latestOverRef.current = null
  }

  const activeTeacherId = activeSlot ? String(activeSlot.teacher?._id || activeSlot.teacher || '') : ''

  const renderPeriodRows = (periodList) =>
    periodList.map((periodItem) => (
      <tr
        key={periodItem.period}
        className="border-b border-slate-100 hover:bg-slate-50/40 transition-colors"
      >
        {/* Cột Tiết học & Thời gian */}
        <td className="p-2.5 text-center bg-slate-50/50 border-r border-slate-200/80 align-middle">
          <div className="text-xs font-bold text-slate-800">{periodItem.name}</div>
          <div className="text-[10px] text-slate-600 mt-0.5 font-medium">
            {periodItem.timeRange}
          </div>
        </td>

        {/* 7 Cột cho 7 ngày trong tuần */}
        {days.map((day) => {
          const slot = grid[day.dayOfWeek]?.[periodItem.period]
          const cellId = `cell-${day.dayOfWeek}-${periodItem.period}`
          const isDropTarget = overTarget?.cellId === cellId

          const slotSubjectCode = String(slot?.subject?.code || slot?.subject?.name || '')
          const slotTeacherId = String(slot?.teacher?._id || slot?.teacher || '')

          const isHighlightedByFilter =
            Boolean(highlightSubjectCode) &&
            slotSubjectCode.toLowerCase() === highlightSubjectCode.toLowerCase()
          const isHighlightedByDrag =
            Boolean(activeSlot) &&
            Boolean(slot) &&
            String(slot._id) !== String(activeSlot._id) &&
            Boolean(activeTeacherId) &&
            slotTeacherId === activeTeacherId
          const isDimmedByFilter =
            Boolean(highlightSubjectCode) && Boolean(slot) && !isHighlightedByFilter

          return (
            <td
              key={day.dayOfWeek}
              className={`p-1.5 border-r border-slate-100 last:border-r-0 align-top ${
                day.isToday ? 'bg-blue-50/20' : ''
              }`}
            >
              <TimetableSlot
                slot={slot}
                dayOfWeek={day.dayOfWeek}
                periodNumber={periodItem.period}
                isTeacherView={isTeacherView}
                isStudentView={isStudentView}
                isEditable={isEditable}
                isBusy={isBusy}
                isDropTarget={isDropTarget}
                isHighlighted={isHighlightedByFilter || isHighlightedByDrag}
                isDimmed={isDimmedByFilter}
                dropConflict={isDropTarget ? overTarget?.conflict : null}
                onClick={handleSlotClick}
                onEmptyClick={onEmptyCellClick}
                onDeleteClick={isEditable ? onDeleteSlotClick : undefined}
              />
            </td>
          )
        })}
      </tr>
    ))

  const tableContent = (
    <div className="space-y-4">
      {/* Live Drag Conflict / Checking Banner */}
      {isEditable && activeSlot && overTarget?.conflict?.hasConflict && (
        <div
          role="alert"
          className="px-4 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2 shadow-xs"
        >
          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
          <span>
            <strong>Cảnh báo trùng lịch:</strong> {overTarget.conflict.message}
          </span>
        </div>
      )}

      {isEditable && activeSlot && overTarget?.checking && !overTarget?.conflict?.hasConflict && (
        <div className="px-4 py-2 rounded-xl bg-blue-50 border border-blue-200 text-blue-800 text-xs flex items-center gap-2">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600 shrink-0" />
          <span>Đang kiểm tra xung đột cho vị trí thả...</span>
        </div>
      )}

      {/* Mobile Scroll Hint Banner */}
      <div className="md:hidden flex items-center justify-between px-3.5 py-2 bg-blue-50 border border-blue-100 rounded-xl text-blue-800 text-xs">
        <div className="flex items-center gap-2">
          <ArrowRightLeft className="w-3.5 h-3.5 text-blue-600 animate-pulse shrink-0" />
          <span>Vuốt ngang bảng để xem tất cả các ngày</span>
        </div>
        <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600">
          7 Ngày
        </span>
      </div>

      {/* Main Table Container với Horizontal Scroll trên Mobile */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto scrollbar-thin scrollbar-thumb-slate-200">
          <table className="w-full min-w-[850px] border-collapse text-left">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-700">
                <th className="p-3.5 text-xs font-bold text-center w-28 shrink-0 border-r border-slate-200/80">
                  <div className="text-slate-800">Tiết / Giờ</div>
                  <div className="text-[10px] text-slate-600 font-normal mt-0.5">Thời lượng</div>
                </th>

                {days.map((day) => (
                  <th
                    key={day.dayOfWeek}
                    className={`p-3 text-center border-r border-slate-200/80 last:border-r-0 transition-colors ${
                      day.isToday
                        ? 'bg-blue-600 text-white font-bold'
                        : 'text-slate-800 font-bold'
                    }`}
                  >
                    <div className="flex items-center justify-center gap-1.5">
                      <span className="text-xs uppercase tracking-wide">{day.name}</span>
                      {day.isToday && (
                        <span className="text-[9px] bg-white text-blue-700 px-1.5 py-0.2 rounded-full font-extrabold uppercase">
                          Hôm nay
                        </span>
                      )}
                    </div>
                    <div
                      className={`text-[11px] font-medium mt-0.5 ${
                        day.isToday ? 'text-blue-100' : 'text-slate-600'
                      }`}
                    >
                      {day.formattedDate}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              <tr className="bg-amber-50/60 border-y border-amber-200/70">
                <td
                  colSpan={8}
                  className="px-4 py-2 text-xs font-bold text-amber-900 tracking-wide"
                >
                  <div className="flex items-center gap-2">
                    <Sun className="w-4 h-4 text-amber-600" />
                    <span>BUỔI SÁNG (Tiết 1 đến Tiết 5)</span>
                  </div>
                </td>
              </tr>

              {renderPeriodRows(morningPeriods)}

              <tr className="bg-indigo-50/60 border-y border-indigo-200/70">
                <td
                  colSpan={8}
                  className="px-4 py-2 text-xs font-bold text-indigo-900 tracking-wide"
                >
                  <div className="flex items-center gap-2">
                    <Moon className="w-4 h-4 text-indigo-600" />
                    <span>BUỔI CHIỀU (Tiết 6 đến Tiết 10)</span>
                  </div>
                </td>
              </tr>

              {renderPeriodRows(afternoonPeriods)}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Chi tiết Tiết học khi click (chế độ chỉ xem) */}
      {selectedSlot && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs"
          onClick={() => setSelectedSlot(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Info className="w-5 h-5 text-blue-600" />
                <h3 className="text-base font-bold text-slate-900">Chi tiết tiết học</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSlot(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Môn học:</span>
                <span className="font-bold text-slate-800">
                  {selectedSlot.subject?.name} ({selectedSlot.subject?.code})
                </span>
              </div>

              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Lớp học:</span>
                <span className="font-bold text-slate-800">{selectedSlot.class?.name}</span>
              </div>

              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Giáo viên:</span>
                <span className="font-bold text-slate-800">
                  {selectedSlot.teacher?.fullName} ({selectedSlot.teacher?.userCode})
                </span>
              </div>

              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Thời gian:</span>
                <span className="font-bold text-slate-800">
                  {selectedSlot.dayOfWeek === 8 ? 'Chủ Nhật' : `Thứ ${selectedSlot.dayOfWeek}`} - Tiết {selectedSlot.period}
                </span>
              </div>

              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Phòng học:</span>
                <span className="font-bold text-slate-800">
                  {selectedSlot.room || selectedSlot.class?.room || 'Phòng học của lớp'}
                </span>
              </div>

              {selectedSlot.note && (
                <div className="pt-2">
                  <span className="text-slate-500 block mb-1">Ghi chú:</span>
                  <p className="p-2.5 bg-slate-50 rounded-xl text-slate-700 font-medium">
                    {selectedSlot.note}
                  </p>
                </div>
              )}
            </div>

            <div className="mt-6 flex justify-end gap-2">
              {onEditSlotClick && (
                <button
                  type="button"
                  onClick={() => {
                    const slotToEdit = selectedSlot
                    setSelectedSlot(null)
                    onEditSlotClick(slotToEdit)
                  }}
                  className="flex items-center gap-1.5 px-4 py-2 bg-slate-100 text-slate-700 rounded-xl text-xs font-semibold hover:bg-slate-200 transition-colors"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Chỉnh sửa</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedSlot(null)}
                className="px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-semibold hover:bg-blue-700 transition-colors"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )

  if (!isEditable) {
    return tableContent
  }

  const overlayColors = activeSlot
    ? getSubjectColor(activeSlot.subject?.name, activeSlot.subject?.code)
    : null

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={gridCollisionDetection}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={handleDragCancel}
    >
      {tableContent}

      <DragOverlay dropAnimation={null}>
        {activeSlot ? (
          <div
            className={`w-44 p-2.5 rounded-xl border-2 shadow-2xl opacity-95 pointer-events-none ${overlayColors.bg} ${overlayColors.border}`}
          >
            <div className="flex items-center justify-between gap-1">
              <p className={`text-xs font-bold truncate ${overlayColors.text}`}>
                {activeSlot.subject?.name || 'Môn học'}
              </p>
              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-white/80 text-slate-700 shrink-0">
                T{activeSlot.period}
              </span>
            </div>
            <p className="text-[11px] text-slate-700 truncate mt-1">
              Lớp: <strong>{activeSlot.class?.name || '-'}</strong>
            </p>
            <p className="text-[11px] text-slate-600 truncate">
              GV: {activeSlot.teacher?.fullName || '-'}
            </p>
            {(activeSlot.room || activeSlot.class?.room) && (
              <p className="text-[10px] text-slate-500 truncate mt-0.5">
                Phòng: {activeSlot.room || activeSlot.class?.room}
              </p>
            )}
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  )
}

export default TimetableGrid
