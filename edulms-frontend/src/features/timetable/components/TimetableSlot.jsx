import { useMemo } from 'react'
import { useDraggable, useDroppable } from '@dnd-kit/core'
import { CSS } from '@dnd-kit/utilities'
import {
  User,
  Users,
  MapPin,
  Clock,
  BookOpen,
  Plus,
  GripVertical,
  AlertTriangle,
  Pencil,
  Trash2,
} from 'lucide-react'
import { getSubjectColor, PERIODS_CONFIG } from '../timetableUtils'

/* ============================================================================
   HẰNG SỐ GIAO DIỆN Ô TIẾT HỌC
============================================================================ */
const MIN_SLOT_HEIGHT_CLASS = 'min-h-[98px]'

/**
 * Component hiển thị chi tiết một tiết học trong bảng thời khóa biểu
 * - Chế độ chỉnh sửa (Admin):
 *   + Kéo thả ở bất kỳ vị trí nào trên thẻ để di chuyển / hoán đổi
 *   + Nút Sửa / Xóa nhanh khi rê chuột vào thẻ
 *   + Nhấp vào ô trống để thêm tiết mới
 * - Hiển thị trực quan trạng thái đích thả: Hợp lệ (Xanh) / Hoán đổi (Indigo) / Trùng lịch (Đỏ)
 */
export const TimetableSlot = ({
  slot,
  dayOfWeek,
  periodNumber,
  isTeacherView = false,
  isStudentView = false,
  isEditable = false,
  isBusy = false,
  isDropTarget = false,
  isHighlighted = false,
  isDimmed = false,
  dropConflict = null,
  onClick,
  onEmptyClick,
  onDeleteClick,
}) => {
  const periodInfo = useMemo(() => {
    return (
      PERIODS_CONFIG.find((p) => p.period === periodNumber) || {
        name: `Tiết ${periodNumber}`,
        timeRange: '',
      }
    )
  }, [periodNumber])

  const cellId = `cell-${dayOfWeek}-${periodNumber}`

  const { setNodeRef: setDropRef, isOver } = useDroppable({
    id: cellId,
    disabled: !isEditable || isBusy,
    data: {
      dayOfWeek,
      period: periodNumber,
      slot: slot || null,
    },
  })

  const {
    attributes,
    listeners,
    setNodeRef: setDragRef,
    transform,
    isDragging,
  } = useDraggable({
    id: slot?._id ? `slot-${slot._id}` : `empty-${dayOfWeek}-${periodNumber}`,
    disabled: !isEditable || !slot || isBusy,
    data: {
      slot,
      dayOfWeek,
      period: periodNumber,
    },
  })

  const dragStyle = transform
    ? {
        transform: CSS.Translate.toString(transform),
        zIndex: isDragging ? 40 : undefined,
      }
    : undefined

  const showDropHighlight = isEditable && (isOver || isDropTarget)
  const hasDropConflict = Boolean(dropConflict?.hasConflict)

  if (!slot) {
    return (
      <div
        ref={setDropRef}
        onClick={() => isEditable && !isBusy && onEmptyClick?.(dayOfWeek, periodNumber)}
        role={isEditable ? 'button' : undefined}
        tabIndex={isEditable ? 0 : undefined}
        onKeyDown={(e) => {
          if (isEditable && !isBusy && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault()
            onEmptyClick?.(dayOfWeek, periodNumber)
          }
        }}
        className={`h-full ${MIN_SLOT_HEIGHT_CLASS} w-full p-2.5 rounded-xl border border-dashed transition-all duration-150 flex flex-col items-center justify-center ${
          showDropHighlight
            ? hasDropConflict
              ? 'border-red-500 bg-red-50 text-red-700 ring-2 ring-red-400 scale-[1.02]'
              : 'border-blue-500 bg-blue-50/90 text-blue-700 ring-2 ring-blue-300 scale-[1.02]'
            : isEditable
              ? 'border-slate-300/90 bg-slate-50/50 hover:bg-blue-50/50 hover:border-blue-300 cursor-pointer group text-slate-400'
              : 'border-slate-200/90 bg-slate-50/40 hover:bg-slate-50 text-slate-300'
        }`}
        title={
          showDropHighlight && hasDropConflict
            ? dropConflict.message
            : isEditable
              ? `Nhấp để thêm tiết vào ${periodInfo.name}`
              : `${periodInfo.name} trống`
        }
      >
        {showDropHighlight && hasDropConflict ? (
          <>
            <AlertTriangle className="w-4 h-4 text-red-600 mb-1 animate-pulse" />
            <span className="text-[10px] font-bold text-center leading-tight">Trùng tiết!</span>
          </>
        ) : isEditable ? (
          <>
            <Plus className="w-4 h-4 text-slate-400 group-hover:text-blue-600 transition-colors" />
            <span className="text-[10px] text-slate-500 group-hover:text-blue-600 font-medium mt-0.5 text-center leading-tight">
              {showDropHighlight ? 'Thả để chuyển tiết' : 'Thêm tiết'}
            </span>
          </>
        ) : (
          <>
            <span className="text-xs text-slate-400 font-medium tracking-wide">-</span>
            <span className="text-[10px] text-slate-400 mt-0.5">{periodInfo.timeRange}</span>
          </>
        )}
      </div>
    )
  }

  const subjectName = slot.subject?.name || 'Môn học'
  const subjectCode = slot.subject?.code || ''
  const teacherName = slot.teacher?.fullName || 'Chưa phân công'
  const className = slot.class?.name || ''
  const roomName = slot.room || slot.class?.room || ''
  const colors = getSubjectColor(subjectName, subjectCode)

  return (
    <div ref={setDropRef} className="h-full relative group/slot">
      <div
        ref={setDragRef}
        style={dragStyle}
        {...(isEditable ? attributes : {})}
        {...(isEditable ? listeners : {})}
        onClick={() => onClick && onClick(slot)}
        className={`h-full ${MIN_SLOT_HEIGHT_CLASS} w-full p-2.5 rounded-xl border transition-all duration-150 flex flex-col justify-between shadow-xs hover:shadow-md ${
          isEditable
            ? isBusy
              ? 'cursor-wait opacity-70'
              : 'cursor-grab active:cursor-grabbing touch-none'
            : 'cursor-pointer'
        } ${colors.bg} ${colors.border} ${
          isDragging ? 'opacity-30 scale-95 border-dashed border-2 border-blue-400' : ''
        } ${isDimmed && !isDragging && !showDropHighlight ? 'opacity-35' : ''} ${
          isHighlighted && !isDragging && !showDropHighlight
            ? 'ring-2 ring-amber-400 border-amber-400 shadow-md'
            : ''
        } ${
          showDropHighlight && !isDragging
            ? hasDropConflict
              ? 'ring-2 ring-red-500 border-red-500 scale-[1.02]'
              : 'ring-2 ring-indigo-500 border-indigo-500 scale-[1.02]'
            : ''
        }`}
        title={
          isEditable
            ? `${subjectName} - Kéo thả để di chuyển/hoán đổi hoặc nhấp để sửa`
            : `${subjectName} - ${periodInfo.name} (${periodInfo.timeRange})`
        }
      >
        {/* Top Header: Môn học & Tiết học */}
        <div>
          <div className="flex items-start justify-between gap-1 mb-1.5">
            <div className="flex items-center gap-1 min-w-0">
              {isEditable && (
                <span
                  aria-label={`Kéo thả ${subjectName}`}
                  className="p-0.5 -ml-1 rounded text-slate-400 shrink-0"
                >
                  <GripVertical className="w-3.5 h-3.5" />
                </span>
              )}
              <BookOpen className={`w-3.5 h-3.5 shrink-0 ${colors.accent}`} />
              <h5
                className={`text-xs font-bold truncate leading-tight ${colors.text}`}
                title={subjectName}
              >
                {subjectName}
              </h5>
            </div>
            <span
              className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full shrink-0 ${colors.badge}`}
            >
              {periodInfo.name}
            </span>
          </div>

          {/* Thông tin Lớp học và Giáo viên */}
          <div className="space-y-1 text-[11px]">
            <div
              className={`flex items-center gap-1.5 truncate ${
                isTeacherView ? 'font-bold text-blue-900' : 'text-slate-700'
              }`}
            >
              <Users className="w-3 h-3 shrink-0 text-slate-600" />
              <span className="truncate">
                Lớp: <strong className="font-semibold">{className || 'Toàn khối'}</strong>
              </span>
            </div>

            <div
              className={`flex items-center gap-1.5 truncate ${
                isStudentView ? 'font-bold text-indigo-900' : 'text-slate-600'
              }`}
            >
              <User className="w-3 h-3 shrink-0 text-slate-600" />
              <span className="truncate">
                GV: <span className="font-medium">{teacherName}</span>
              </span>
            </div>
          </div>
        </div>

        {/* Bottom Footer: Phòng học & Thời gian */}
        <div className="mt-2 pt-1.5 border-t border-slate-200/60 flex items-center justify-between text-[10px] text-slate-600">
          <span className="flex items-center gap-1 truncate" title={`Phòng: ${roomName || 'Tiêu chuẩn'}`}>
            <MapPin className="w-2.5 h-2.5 shrink-0 text-slate-600" />
            <span className="truncate">{roomName ? `P.${roomName}` : 'Phòng học'}</span>
          </span>
          <span className="flex items-center gap-1 shrink-0 text-[9px] text-slate-600 font-medium">
            <Clock className="w-2.5 h-2.5 shrink-0" />
            <span>{periodInfo.timeRange}</span>
          </span>
        </div>
      </div>

      {/* Thanh thao tác nhanh khi rê chuột (chế độ chỉnh sửa Admin) */}
      {isEditable && !isDragging && !showDropHighlight && !isBusy && (
        <div className="absolute top-1 right-1 opacity-0 group-hover/slot:opacity-100 focus-within:opacity-100 transition-opacity flex items-center gap-0.5 bg-white/95 backdrop-blur-xs border border-slate-200 rounded-lg p-0.5 shadow-sm z-10">
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation()
              onClick?.(slot)
            }}
            aria-label={`Sửa tiết ${subjectName}`}
            title="Sửa tiết học"
            className="p-1 rounded text-slate-600 hover:text-blue-600 hover:bg-blue-50 transition-colors"
          >
            <Pencil className="w-3 h-3" />
          </button>
          {onDeleteClick && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation()
                onDeleteClick(slot)
              }}
              aria-label={`Xóa tiết ${subjectName}`}
              title="Xóa tiết học"
              className="p-1 rounded text-slate-600 hover:text-red-600 hover:bg-red-50 transition-colors"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
        </div>
      )}

      {showDropHighlight && hasDropConflict && !isDragging && (
        <div className="absolute inset-x-1 bottom-1 px-2 py-1 rounded-lg bg-red-600 text-white text-[10px] font-bold flex items-center justify-center gap-1 shadow-md pointer-events-none animate-pulse">
          <AlertTriangle className="w-3 h-3 shrink-0" />
          <span className="truncate">Trùng lịch!</span>
        </div>
      )}

      {showDropHighlight && !hasDropConflict && !isDragging && (
        <div className="absolute inset-x-1 bottom-1 px-2 py-1 rounded-lg bg-indigo-600 text-white text-[10px] font-bold flex items-center justify-center shadow-md pointer-events-none">
          <span className="truncate">Thả để hoán đổi</span>
        </div>
      )}
    </div>
  )
}

export default TimetableSlot
