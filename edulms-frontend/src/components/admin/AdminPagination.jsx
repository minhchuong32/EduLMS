import { ChevronLeft, ChevronRight } from 'lucide-react'

/**
 * Component phân trang dùng chung cho toàn bộ bảng/danh sách trong khu vực Admin.
 * Hỗ trợ cả phân trang server-side lẫn client-side, hiển thị rõ tổng số bản ghi,
 * chọn số dòng/trang, nút Trước/Sau và chỉ số trang.
 */
export const AdminPagination = ({
  page = 1,
  totalPages = 1,
  total = 0,
  pageSize = 10,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 15, 20, 50],
  itemLabel = 'bản ghi',
}) => {
  if (total === 0) return null

  const safeTotalPages = Math.max(1, totalPages || Math.ceil(total / pageSize))
  const safePage = Math.min(Math.max(1, page), safeTotalPages)
  const startItem = (safePage - 1) * pageSize + 1
  const endItem = Math.min(total, safePage * pageSize)

  // Tính tối đa 5 nút số trang quanh trang hiện tại
  const getVisiblePages = () => {
    const pages = []
    let start = Math.max(1, safePage - 2)
    let end = Math.min(safeTotalPages, start + 4)
    if (end - start < 4) {
      start = Math.max(1, end - 4)
    }
    for (let i = start; i <= end; i += 1) {
      pages.push(i)
    }
    return pages
  }

  return (
    <div
      data-testid="admin-pagination"
      className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-4 py-3 border-t border-slate-200 bg-slate-50/90 text-xs text-slate-600"
    >
      <div className="flex flex-wrap items-center gap-3">
        <span>
          Hiển thị <strong className="text-slate-900">{startItem}–{endItem}</strong> /{' '}
          <strong className="text-slate-900">{total}</strong> {itemLabel}
        </span>

        {typeof onPageSizeChange === 'function' && (
          <label className="inline-flex items-center gap-1.5 text-slate-600">
            <span>Mỗi trang:</span>
            <select
              aria-label="Số dòng mỗi trang"
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="px-2 py-1 rounded-lg border border-slate-300 bg-white text-slate-800 font-medium focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
            >
              {pageSizeOptions.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="flex items-center gap-1.5 flex-wrap">
        <button
          type="button"
          onClick={() => onPageChange?.(safePage - 1)}
          disabled={safePage <= 1}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-medium hover:bg-slate-100 disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span>Trước</span>
        </button>

        {getVisiblePages().map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => onPageChange?.(p)}
            aria-current={p === safePage ? 'page' : undefined}
            className={`min-w-8 px-2.5 py-1.5 rounded-lg font-semibold border transition-colors ${
              p === safePage
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
            }`}
          >
            {p}
          </button>
        ))}

        <button
          type="button"
          onClick={() => onPageChange?.(safePage + 1)}
          disabled={safePage >= safeTotalPages}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-medium hover:bg-slate-100 disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
        >
          <span>Sau</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  )
}

export default AdminPagination

