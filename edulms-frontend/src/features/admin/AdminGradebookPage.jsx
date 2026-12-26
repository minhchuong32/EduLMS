import { useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  Award,
  BookOpen,
  Calendar,
  ClipboardList,
  Download,
  Eye,
  Filter,
  GraduationCap,
  RefreshCw,
  Search,
  TrendingUp,
  Users,
  X,
} from 'lucide-react'
import gradebookApi from '@/api/gradebookApi'
import LoadingSpinner from '@/components/common/LoadingSpinner'
import AdminPagination from '@/components/admin/AdminPagination'

const getPerformanceBadge = (perf) => {
  switch (perf) {
    case 'Giỏi':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200'
    case 'Khá':
      return 'bg-blue-50 text-blue-700 border-blue-200'
    case 'Trung bình':
      return 'bg-amber-50 text-amber-800 border-amber-200'
    case 'Yếu':
    case 'Kém':
      return 'bg-rose-50 text-rose-700 border-rose-200'
    default:
      return 'bg-slate-100 text-slate-600 border-slate-200'
  }
}

const formatScore = (val) => {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return '—'
  return Number(val).toFixed(2)
}

const formatScoreList = (list) => {
  if (!Array.isArray(list) || list.length === 0) return '—'
  return list.join(', ')
}

const escapeCsvCell = (val) => {
  const str = val === null || val === undefined ? '' : String(val)
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

export const AdminGradebookPage = () => {
  const [students, setStudents] = useState([])
  const [selectedAcademicYear, setSelectedAcademicYear] = useState('')
  const [availableAcademicYears, setAvailableAcademicYears] = useState([])
  const [stats, setStats] = useState({
    totalStudents: 0,
    gradedStudents: 0,
    overallYearAverage: null,
    excellentCount: 0,
    goodCount: 0,
    averageCount: 0,
    belowAverageCount: 0,
  })
  const [filterOptions, setFilterOptions] = useState({
    grades: [],
    classes: [],
  })
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 15,
    total: 0,
    totalPages: 1,
  })

  // Bộ lọc
  const [academicYear, setAcademicYear] = useState('')
  const [gradeId, setGradeId] = useState('ALL')
  const [classId, setClassId] = useState('ALL')
  const [searchInput, setSearchInput] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(15)

  const [loading, setLoading] = useState(true)
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState(null)
  const [reloadKey, setReloadKey] = useState(0)

  // Modal chi tiết bảng điểm tổng thể của 1 học sinh
  const [activeStudentRow, setActiveStudentRow] = useState(null)
  const [detailData, setDetailData] = useState(null)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [detailError, setDetailError] = useState(null)
  const [detailSemesterTab, setDetailSemesterTab] = useState('HK1') // 'HK1' | 'HK2' | 'ALL'

  // Debounce từ khóa tìm kiếm 300ms
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(timer)
  }, [searchInput])

  // Tải danh sách học sinh toàn trường + điểm cả năm theo năm học
  useEffect(() => {
    let active = true
    const params = {
      page,
      limit: pageSize,
    }
    if (academicYear) params.academicYear = academicYear
    if (gradeId && gradeId !== 'ALL') params.gradeId = gradeId
    if (classId && classId !== 'ALL') params.classId = classId
    if (debouncedSearch) params.search = debouncedSearch

    Promise.resolve()
      .then(() => {
        if (!active) return null
        setLoading(true)
        setError(null)
        return gradebookApi.getAdminStudentGradebooks(params)
      })
      .then((res) => {
        if (!active || !res) return
        const data = res?.data ?? res ?? {}
        setStudents(Array.isArray(data.students) ? data.students : [])
        if (data.selectedAcademicYear) {
          setSelectedAcademicYear(data.selectedAcademicYear)
        }
        if (Array.isArray(data.availableAcademicYears)) {
          setAvailableAcademicYears(data.availableAcademicYears)
        }
        if (data.stats) setStats(data.stats)
        if (data.filters) {
          setFilterOptions({
            grades: Array.isArray(data.filters.grades) ? data.filters.grades : [],
            classes: Array.isArray(data.filters.classes) ? data.filters.classes : [],
          })
        }
        if (data.pagination) {
          setPagination(data.pagination)
        }
      })
      .catch((err) => {
        if (!active) return
        setError(
          err?.message || 'Không thể tải danh sách sổ điểm học sinh. Vui lòng thử lại!'
        )
        setStudents([])
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [academicYear, gradeId, classId, debouncedSearch, page, pageSize, reloadKey])

  // Đóng modal bằng phím Escape
  useEffect(() => {
    if (!activeStudentRow) return undefined
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setActiveStudentRow(null)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [activeStudentRow])

  // Mở modal chi tiết bảng điểm tổng thể của học sinh
  const handleOpenStudentDetail = async (row) => {
    const stId = row?.student?._id
    if (!stId) return
    const targetYear = academicYear || selectedAcademicYear || row.academicYear || ''

    setActiveStudentRow(row)
    setDetailData(null)
    setDetailError(null)
    setDetailSemesterTab('HK1')
    setLoadingDetail(true)

    try {
      const res = await gradebookApi.getAdminStudentGradebookDetail(
        stId,
        targetYear ? { academicYear: targetYear } : {}
      )
      setDetailData(res?.data ?? res ?? null)
    } catch (err) {
      setDetailError(
        err?.message || 'Không thể tải chi tiết bảng điểm tổng thể của học sinh.'
      )
    } finally {
      setLoadingDetail(false)
    }
  }

  // Lọc danh sách lớp theo khối đang chọn
  const visibleClasses = useMemo(() => {
    if (gradeId === 'ALL') return filterOptions.classes
    return filterOptions.classes.filter(
      (c) => String(c.grade?._id || c.grade) === String(gradeId)
    )
  }, [filterOptions.classes, gradeId])

  const handleResetFilters = () => {
    setAcademicYear('')
    setGradeId('ALL')
    setClassId('ALL')
    setSearchInput('')
    setDebouncedSearch('')
    setPage(1)
  }

  // Xuất CSV UTF-8 danh sách học sinh + điểm cả năm
  const handleExportCsv = async () => {
    try {
      setExporting(true)
      const params = {
        page: 1,
        limit: 50,
      }
      if (academicYear) params.academicYear = academicYear
      if (gradeId && gradeId !== 'ALL') params.gradeId = gradeId
      if (classId && classId !== 'ALL') params.classId = classId
      if (debouncedSearch) params.search = debouncedSearch

      const firstRes = await gradebookApi.getAdminStudentGradebooks(params)
      const firstData = firstRes?.data ?? firstRes ?? {}
      const allExportRows = [...(firstData.students || [])]
      const totalPages = firstData.pagination?.totalPages || 1
      for (let p = 2; p <= Math.min(totalPages, 20); p += 1) {
        const nextRes = await gradebookApi.getAdminStudentGradebooks({ ...params, page: p })
        const nextData = nextRes?.data ?? nextRes ?? {}
        if (Array.isArray(nextData.students)) {
          allExportRows.push(...nextData.students)
        }
      }

      const headers = [
        'STT',
        'Mã học sinh',
        'Họ và tên',
        'Lớp',
        'Năm học',
        'ĐTB HK1',
        'ĐTB HK2',
        'Điểm cả năm',
        'Học lực cả năm',
      ]

      const csvLines = [
        headers.map(escapeCsvCell).join(','),
        ...allExportRows.map((row, index) =>
          [
            index + 1,
            row.student?.userCode || '',
            row.student?.fullName || '',
            row.classInfo?.name || '',
            row.academicYear || '',
            row.hk1Average !== null && row.hk1Average !== undefined ? row.hk1Average : '',
            row.hk2Average !== null && row.hk2Average !== undefined ? row.hk2Average : '',
            row.yearAverage !== null && row.yearAverage !== undefined ? row.yearAverage : '',
            row.academicPerformance || '',
          ]
            .map(escapeCsvCell)
            .join(',')
        ),
      ]

      const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], {
        type: 'text/csv;charset=utf-8;',
      })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      const yearSuffix = academicYear || selectedAcademicYear || 'nam-hoc'
      link.href = url
      link.download = `so-diem-hoc-sinh-${yearSuffix}.csv`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
    } catch (err) {
      setError(err?.message || 'Không thể xuất tệp CSV sổ điểm.')
    } finally {
      setExporting(false)
    }
  }

  const goodAndExcellentRate =
    stats.gradedStudents > 0
      ? Math.round(((stats.excellentCount + stats.goodCount) / stats.gradedStudents) * 100)
      : 0

  const displayYear = academicYear || selectedAcademicYear || '—'

  return (
    <div className="space-y-6 w-full">
      {/* Header trang */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 flex items-center gap-2.5">
            <ClipboardList className="w-6 h-6 text-indigo-600 shrink-0" />
            <span>Sổ điểm học sinh toàn trường</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Tra cứu điểm trung bình cả năm và xếp loại học lực của toàn bộ học sinh theo năm học. Nhấp vào từng học sinh để xem chi tiết bảng điểm tất cả các môn.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={exporting || students.length === 0}
            data-testid="export-admin-gradebook-btn"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-slate-900 hover:bg-slate-800 text-white disabled:opacity-50 transition-colors shadow-xs"
          >
            <Download className="w-4 h-4" />
            <span>{exporting ? 'Đang xuất...' : 'Xuất CSV'}</span>
          </button>
        </div>
      </div>

      {/* Thẻ KPI tóm tắt */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500 font-medium">Tổng số học sinh</p>
            <p className="text-xl font-bold text-slate-900">{stats.totalStudents}</p>
            <p className="text-[11px] text-slate-400">
              {stats.gradedStudents} HS đủ điểm cả năm
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500 font-medium">ĐTB cả năm toàn trường</p>
            <p className="text-xl font-bold text-slate-900">
              {formatScore(stats.overallYearAverage)}
            </p>
            <p className="text-[11px] text-slate-400">Năm học {displayYear}</p>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500 font-medium">Giỏi & Khá (Cả năm)</p>
            <p className="text-xl font-bold text-emerald-700">{goodAndExcellentRate}%</p>
            <p className="text-[11px] text-slate-400">
              {stats.excellentCount} Giỏi · {stats.goodCount} Khá
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500 font-medium">Dưới trung bình (&lt; 5.0)</p>
            <p className="text-xl font-bold text-rose-700">{stats.belowAverageCount}</p>
            <p className="text-[11px] text-slate-400">Trung bình: {stats.averageCount}</p>
          </div>
        </div>
      </div>

      {/* Bộ lọc đa chiều */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-700 uppercase tracking-wider">
            <Filter className="w-4 h-4 text-indigo-600" />
            <span>Bộ lọc danh sách học sinh</span>
          </div>
          <button
            type="button"
            onClick={handleResetFilters}
            className="text-xs font-medium text-indigo-600 hover:text-indigo-800 hover:underline"
          >
            Đặt lại bộ lọc
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Năm học */}
          <div>
            <label className="text-[11px] font-semibold text-slate-600 mb-1 flex items-center gap-1">
              <Calendar className="w-3 h-3" /> Năm học
            </label>
            <select
              aria-label="Chọn năm học"
              value={academicYear || selectedAcademicYear || ''}
              onChange={(e) => {
                setAcademicYear(e.target.value)
                setClassId('ALL')
                setPage(1)
              }}
              className="w-full px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:bg-white focus:border-indigo-500"
            >
              {availableAcademicYears.length === 0 ? (
                <option value="">Chưa có dữ liệu năm học</option>
              ) : (
                availableAcademicYears.map((y) => (
                  <option key={y} value={y}>
                    Năm học {y}
                  </option>
                ))
              )}
            </select>
          </div>

          {/* Khối */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Khối học</label>
            <select
              aria-label="Chọn khối học"
              value={gradeId}
              onChange={(e) => {
                setGradeId(e.target.value)
                setClassId('ALL')
                setPage(1)
              }}
              className="w-full px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:bg-white focus:border-indigo-500"
            >
              <option value="ALL">Tất cả khối</option>
              {filterOptions.grades.map((g) => (
                <option key={g._id} value={g._id}>
                  {g.name || `Khối ${g.level}`}
                </option>
              ))}
            </select>
          </div>

          {/* Lớp */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Lớp học</label>
            <select
              aria-label="Chọn lớp học"
              value={classId}
              onChange={(e) => {
                setClassId(e.target.value)
                setPage(1)
              }}
              className="w-full px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:bg-white focus:border-indigo-500"
            >
              <option value="ALL">Tất cả lớp</option>
              {visibleClasses.map((c) => (
                <option key={c._id} value={c._id}>
                  Lớp {c.name} ({c.academicYear})
                </option>
              ))}
            </select>
          </div>

          {/* Tìm học sinh */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Tìm kiếm học sinh
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Nhập họ tên hoặc mã HS..."
                className="w-full pl-8 pr-7 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:bg-white focus:border-indigo-500"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput('')}
                  aria-label="Xóa từ khóa"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Thông báo lỗi */}
      {error && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2.5"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span className="flex-1">{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="p-1 text-rose-500 hover:text-rose-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Bảng chính: Danh sách học sinh toàn trường + điểm cả năm (1 hàng = 1 học sinh) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="py-14 flex justify-center">
            <LoadingSpinner text="Đang tải danh sách học sinh và điểm cả năm..." />
          </div>
        ) : students.length === 0 ? (
          <div className="py-14 px-6 text-center space-y-2">
            <GraduationCap className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">
              Không tìm thấy học sinh phù hợp trong năm học này
            </p>
            <p className="text-xs text-slate-500">
              Hãy thử chọn năm học, khối, lớp khác hoặc thay đổi từ khóa tìm kiếm.
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-900 admin-dark-thead">
                    <th className="py-3.5 px-4 font-semibold text-white w-12 text-center">
                      STT
                    </th>
                    <th className="py-3.5 px-4 font-semibold text-white min-w-[220px]">
                      Học sinh
                    </th>
                    <th className="py-3.5 px-4 font-semibold text-white min-w-[150px]">
                      Lớp / Năm học
                    </th>
                    <th className="py-3.5 px-4 font-semibold text-white text-center">
                      ĐTB HK1
                    </th>
                    <th className="py-3.5 px-4 font-semibold text-white text-center">
                      ĐTB HK2
                    </th>
                    <th className="py-3.5 px-4 font-semibold text-white text-center">
                      Điểm cả năm
                    </th>
                    <th className="py-3.5 px-4 font-semibold text-white text-center">
                      Học lực
                    </th>
                    <th className="py-3.5 px-4 font-semibold text-white text-right">
                      Chi tiết
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {students.map((row, idx) => {
                    const rowIndex = (pagination.page - 1) * pagination.limit + idx + 1
                    return (
                      <tr
                        key={row.student?._id || idx}
                        data-testid={`student-grade-row-${row.student?._id}`}
                        onClick={() => void handleOpenStudentDetail(row)}
                        className="hover:bg-indigo-50/50 transition-colors cursor-pointer group"
                      >
                        <td className="py-3.5 px-4 text-center text-slate-500 font-medium">
                          {rowIndex}
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-semibold text-slate-900 group-hover:text-indigo-700 transition-colors">
                            {row.student?.fullName || '—'}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Mã HS: {row.student?.userCode || '—'}
                          </p>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="inline-block font-semibold text-slate-800">
                            {row.classInfo?.name ? `Lớp ${row.classInfo.name}` : 'Chưa xếp lớp'}
                          </span>
                          <p className="text-[11px] text-slate-500">
                            {row.academicYear || displayYear}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-center font-medium text-slate-700">
                          {formatScore(row.hk1Average)}
                        </td>
                        <td className="py-3.5 px-4 text-center font-medium text-slate-700">
                          {formatScore(row.hk2Average)}
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          {row.yearAverage !== null && row.yearAverage !== undefined ? (
                            <span className="inline-flex items-center justify-center min-w-12 px-2.5 py-1 rounded-lg bg-slate-900 text-white font-bold">
                              {formatScore(row.yearAverage)}
                            </span>
                          ) : (
                            <span
                              title="Chưa đủ dữ liệu HK1 và HK2"
                              className="text-slate-400 font-semibold"
                            >
                              —
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          {row.academicPerformance ? (
                            <span
                              className={`inline-block px-2.5 py-0.5 rounded-full border font-semibold ${getPerformanceBadge(
                                row.academicPerformance
                              )}`}
                            >
                              {row.academicPerformance}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              void handleOpenStudentDetail(row)
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Xem bảng điểm</span>
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            <AdminPagination
              page={pagination.page}
              totalPages={pagination.totalPages}
              total={pagination.total}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size)
                setPage(1)
              }}
              itemLabel="học sinh"
            />
          </>
        )}
      </div>

      {/* ==================== MODAL CHI TIẾT BẢNG ĐIỂM TỔNG THỂ HỌC SINH ==================== */}
      {activeStudentRow && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="student-gradebook-modal-title"
          data-testid="student-gradebook-detail-modal"
          onClick={() => setActiveStudentRow(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 backdrop-blur-xs p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden"
          >
            {/* Header Modal */}
            <div className="px-6 py-4 bg-slate-900 text-white flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <GraduationCap className="w-5 h-5 text-indigo-300 shrink-0" />
                  <h2
                    id="student-gradebook-modal-title"
                    className="text-base sm:text-lg font-bold text-white"
                  >
                    Bảng điểm tổng thể — {detailData?.student?.fullName || activeStudentRow.student?.fullName}
                  </h2>
                </div>
                <p className="text-xs text-slate-300">
                  Mã HS: <strong className="text-white">{detailData?.student?.userCode || activeStudentRow.student?.userCode}</strong>
                  {' · '}
                  Lớp:{' '}
                  <strong className="text-white">
                    {detailData?.classInfo?.name || activeStudentRow.classInfo?.name || '—'}
                  </strong>
                  {' · '}
                  Năm học:{' '}
                  <strong className="text-white">
                    {detailData?.academicYear || activeStudentRow.academicYear || displayYear}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                aria-label="Đóng bảng điểm chi tiết"
                onClick={() => setActiveStudentRow(null)}
                className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Nội dung Modal */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {loadingDetail ? (
                <div className="py-14 flex justify-center">
                  <LoadingSpinner text="Đang tải bảng điểm chi tiết các môn..." />
                </div>
              ) : detailError ? (
                <div
                  role="alert"
                  className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{detailError}</span>
                </div>
              ) : (
                <>
                  {/* Tóm tắt điểm tổng hợp của học sinh */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <p className="text-[11px] text-slate-500 font-medium">ĐTB Học kỳ 1</p>
                      <p className="text-lg font-bold text-slate-900 mt-0.5">
                        {formatScore(detailData?.summary?.hk1Average)}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <p className="text-[11px] text-slate-500 font-medium">ĐTB Học kỳ 2</p>
                      <p className="text-lg font-bold text-slate-900 mt-0.5">
                        {formatScore(detailData?.summary?.hk2Average)}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200">
                      <p className="text-[11px] text-indigo-700 font-semibold">ĐTB Cả năm</p>
                      <p className="text-lg font-bold text-indigo-900 mt-0.5">
                        {formatScore(detailData?.summary?.yearAverage)}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-col justify-between">
                      <p className="text-[11px] text-slate-500 font-medium">Học lực cả năm</p>
                      <div className="mt-1">
                        {detailData?.summary?.academicPerformance ? (
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full border text-xs font-bold ${getPerformanceBadge(
                              detailData.summary.academicPerformance
                            )}`}
                          >
                            {detailData.summary.academicPerformance}
                          </span>
                        ) : (
                          <span className="text-sm font-semibold text-slate-400">—</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Bộ chọn học kỳ cho các cột điểm thành phần */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold text-slate-700">
                      Bảng điểm chi tiết từng môn ({detailData?.subjects?.length || 0} môn)
                    </p>
                    <div className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                      {[
                        { id: 'HK1', label: 'Thành phần HK1' },
                        { id: 'HK2', label: 'Thành phần HK2' },
                        { id: 'ALL', label: 'Tất cả thành phần' },
                      ].map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setDetailSemesterTab(tab.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                            detailSemesterTab === tab.id
                              ? 'bg-slate-900 text-white shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Bảng chi tiết các môn */}
                  {!detailData?.subjects || detailData.subjects.length === 0 ? (
                    <div className="py-10 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
                      <p className="text-sm font-semibold text-slate-700">
                        Chưa có dữ liệu điểm môn học trong năm học này
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-900 admin-dark-thead">
                            <th className="py-3 px-3 font-semibold text-white min-w-[140px]">
                              Môn học
                            </th>
                            <th className="py-3 px-2.5 font-semibold text-white text-center">
                              Miệng (x1)
                            </th>
                            <th className="py-3 px-2.5 font-semibold text-white text-center">
                              15p (x1)
                            </th>
                            <th className="py-3 px-2.5 font-semibold text-white text-center">
                              1 tiết (x2)
                            </th>
                            <th className="py-3 px-2.5 font-semibold text-white text-center">
                              Giữa kỳ (x2)
                            </th>
                            <th className="py-3 px-2.5 font-semibold text-white text-center">
                              Cuối kỳ (x3)
                            </th>
                            <th className="py-3 px-2.5 font-semibold text-white text-center">
                              ĐTB HK1
                            </th>
                            <th className="py-3 px-2.5 font-semibold text-white text-center">
                              ĐTB HK2
                            </th>
                            <th className="py-3 px-2.5 font-semibold text-white text-center">
                              ĐTB cả năm
                            </th>
                            <th className="py-3 px-3 font-semibold text-white min-w-[120px]">
                              Nhận xét / Xếp loại
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {detailData.subjects.map((subRow, sIdx) => {
                            const comp =
                              subRow.components?.[detailSemesterTab] ||
                              subRow.components?.ALL ||
                              {}
                            const regularMerged = [
                              ...(comp['15min'] || []),
                              ...(comp.regular || []),
                            ]
                            return (
                              <tr key={subRow.subject?._id || sIdx} className="hover:bg-slate-50">
                                <td className="py-2.5 px-3">
                                  <p className="font-semibold text-slate-900">
                                    {subRow.subject?.name || '—'}
                                  </p>
                                  {subRow.teacher?.fullName && (
                                    <p className="text-[11px] text-slate-400">
                                      GV: {subRow.teacher.fullName}
                                    </p>
                                  )}
                                </td>
                                <td className="py-2.5 px-2.5 text-center text-slate-700">
                                  {formatScoreList(comp.oral)}
                                </td>
                                <td className="py-2.5 px-2.5 text-center text-slate-700">
                                  {formatScoreList(regularMerged)}
                                </td>
                                <td className="py-2.5 px-2.5 text-center text-slate-700">
                                  {formatScoreList(comp['45min'])}
                                </td>
                                <td className="py-2.5 px-2.5 text-center text-slate-700">
                                  {formatScoreList(comp.midterm)}
                                </td>
                                <td className="py-2.5 px-2.5 text-center text-slate-700 font-medium">
                                  {formatScoreList(comp.final)}
                                </td>
                                <td className="py-2.5 px-2.5 text-center font-semibold text-slate-800">
                                  {formatScore(subRow.hk1Average)}
                                </td>
                                <td className="py-2.5 px-2.5 text-center font-semibold text-slate-800">
                                  {formatScore(subRow.hk2Average)}
                                </td>
                                <td className="py-2.5 px-2.5 text-center">
                                  {subRow.yearAverage !== null && subRow.yearAverage !== undefined ? (
                                    <span className="inline-flex items-center justify-center min-w-10 px-2 py-0.5 rounded-md bg-indigo-600 text-white font-bold">
                                      {formatScore(subRow.yearAverage)}
                                    </span>
                                  ) : (
                                    <span className="text-slate-400">—</span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-slate-600">
                                  {subRow.academicPerformance && (
                                    <span
                                      className={`inline-block px-2 py-0.5 rounded-full border text-[11px] font-semibold mr-1 ${getPerformanceBadge(
                                        subRow.academicPerformance
                                      )}`}
                                    >
                                      {subRow.academicPerformance}
                                    </span>
                                  )}
                                  {Array.isArray(subRow.notes) && subRow.notes.length > 0 ? (
                                    <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                                      {subRow.notes.join('; ')}
                                    </p>
                                  ) : !subRow.academicPerformance ? (
                                    <span className="text-slate-400">Chưa đủ HK1 & HK2</span>
                                  ) : null}
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Footer Modal */}
            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2">
              <p className="text-[11px] text-slate-500">
                Công thức ĐTB cả năm theo Thông tư 22: (ĐTB HK1 + 2 × ĐTB HK2) / 3. Chế độ chỉ đọc (Admin).
              </p>
              <button
                type="button"
                onClick={() => setActiveStudentRow(null)}
                className="px-4 py-2 text-xs font-semibold rounded-xl bg-slate-900 hover:bg-slate-800 text-white transition-colors"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default AdminGradebookPage
