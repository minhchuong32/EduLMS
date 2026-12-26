import { useEffect } from 'react'
import { LogOut, X } from 'lucide-react'

/**
 * Modal xác nhận đăng xuất dùng chung cho Header và Sidebar (Desktop & Mobile)
 */
export const LogoutConfirmModal = ({
  open,
  onCancel,
  onConfirm,
  loading = false,
  userName = '',
}) => {
  useEffect(() => {
    if (!open) return undefined
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !loading) {
        onCancel?.()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, loading, onCancel])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
      onClick={() => !loading && onCancel?.()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="logout-confirm-title"
      data-testid="logout-confirm-modal"
    >
      <div
        className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden text-slate-800"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center shrink-0">
              <LogOut className="w-5 h-5" />
            </div>
            <div>
              <h2 id="logout-confirm-title" className="text-base font-bold text-slate-900">
                Xác nhận đăng xuất
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Phiên làm việc hiện tại sẽ kết thúc.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            aria-label="Đóng hộp thoại xác nhận"
            className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-4 text-sm text-slate-600 leading-relaxed">
          Bạn có chắc chắn muốn đăng xuất
          {userName ? (
            <>
              {' '}
              khỏi tài khoản <strong className="text-slate-900">{userName}</strong>
            </>
          ) : null}{' '}
          không?
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3.5 bg-slate-50 border-t border-slate-100">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-xl transition-colors disabled:opacity-50"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            data-testid="confirm-logout-button"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition-colors shadow-xs disabled:opacity-60"
          >
            <LogOut className="w-4 h-4" />
            <span>{loading ? 'Đang đăng xuất...' : 'Xác nhận đăng xuất'}</span>
          </button>
        </div>
      </div>
    </div>
  )
}

export default LogoutConfirmModal

