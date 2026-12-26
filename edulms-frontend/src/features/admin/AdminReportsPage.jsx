import { useCallback, useEffect, useState } from 'react'
import {
  BarChart3,
  Download,
  RefreshCw,
  AlertCircle,
  BookOpen,
  School,
  Award,
  CheckCircle2,
} from 'lucide-react'
import adminApi from '@/api/adminApi'
import { useToast } from '@/context/ToastContext'
import AdminPagination from '@/components/admin/AdminPagination'

const AdminReportsPage = () => {
  const toast = useToast()
  const [data, setData] = useState(null)
  const [academicYear, setAcademicYear] = useState('')
  const [semester, setSemester] = useState('')
  const [loading, setLoading] = useState(true)
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState('')
  const [subjectPage, setSubjectPage] = useState(1)
  const [classPage, setClassPage] = useState(1)
  const [classPageSize, setClassPageSize] = useState(10)

  const loadReports = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const params = {}
      if (academicYear) params.academicYear = academicYear
      if (semester) params.semester = semester
      const res = await adminApi.getReports(params)
      setData(res?.data?.data ?? res?.data ?? res)
    } catch (err) {
      setError(err?.message || 'Không thể tải báo cáo học vụ.')
    } finally {
      setLoading(false)
    }
  }, [academicYear, semester])

  useEffect(() => {
    let active = true
    const params = {}
    if (academicYear) params.academicYear = academicYear
    if (semester) params.semester = semester

    adminApi
      .getReports(params)
      .then((res) => {
        if (!active) return
        setData(res?.data?.data ?? res?.data ?? res)
        setError('')
      })
      .catch((err) => {
        if (!active) return
        setError(err?.message || 'Không thể tải báo cáo học vụ.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [academicYear, semester])

  const handleExportCsv = async () => {
    setExporting(true)
    try {
      const params = {}
      if (academicYear) params.academicYear = academicYear
      if (semester) params.semester = semester
      const res = await adminApi.exportReportsCsv(params)
      const raw = res instanceof Blob ? res : res?.data instanceof Blob ? res.data : res?.data ?? res
      const blob =
        raw instanceof Blob
          ? raw
          : new Blob([typeof raw === 'string' ? raw : ''], {
              type: 'text/csv;charset=utf-8;',
            })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', 'bao-cao-hoc-vu.csv')
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
      toast.success('Đã xuất file báo cáo CSV thành công')
    } catch (err) {
      toast.error(err?.message || 'Không thể xuất file báo cáo')
    } finally {
      setExporting(false)
    }
  }

  const overview = data?.overview || {}
  const gradeSummary = Array.isArray(data?.gradeSummary) ? data.gradeSummary : []
  const subjectPerformance = Array.isArray(data?.subjectPerformance) ? data.subjectPerformance : []
  const classReports = Array.isArray(data?.classReports) ? data.classReports : []
  const academicYears = Array.isArray(data?.filters?.academicYears)
    ? data.filters.academicYears
    : []

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Báo cáo học vụ toàn trường</h1>
          <p className="text-sm text-slate-500 mt-1">
            Tổng hợp sĩ số theo khối, kết quả theo môn học, bảng tổng kết lớp và xuất CSV.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
          <select
            aria-label="Chọn năm học"
            value={academicYear}
            onChange={(e) => setAcademicYear(e.target.value)}
            className="w-full sm:w-auto px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
          >
            <option value="">Tất cả năm học</option>
            {academicYears.map((yr) => (
              <option key={yr} value={yr}>
                Năm học {yr}
              </option>
            ))}
          </select>
          <select
            aria-label="Chọn học kỳ"
            value={semester}
            onChange={(e) => setSemester(e.target.value)}
            className="w-full sm:w-auto px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
          >
            <option value="">Cả năm (HK1 + HK2)</option>
            <option value="HK1">Học kỳ 1</option>
            <option value="HK2">Học kỳ 2</option>
          </select>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={exporting || loading}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-600 rounded-xl hover:bg-emerald-700 disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            {exporting ? 'Đang xuất...' : 'Xuất CSV'}
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-red-700 text-sm">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={loadReports}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-red-600 text-white rounded-lg hover:bg-red-700"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Thử lại
          </button>
        </div>
      )}

      {loading ? (
        <div data-testid="reports-loading" className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-24 bg-white rounded-2xl border border-slate-100 animate-pulse" />
            ))}
          </div>
          <div className="h-64 bg-white rounded-2xl border border-slate-100 animate-pulse" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-sm text-slate-500">Tổng lớp học</p>
                <School className="w-5 h-5 text-blue-600" />
              </div>
              <p className="text-2xl font-bold text-slate-900 mt-2">{overview.totalClasses ?? 0}</p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-sm text-slate-500">Bài tập đã giao</p>
                <BookOpen className="w-5 h-5 text-indigo-600" />
              </div>
              <p className="text-2xl font-bold text-slate-900 mt-2">
                {overview.totalAssignments ?? 0}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-sm text-slate-500">Nộp bài đúng hạn</p>
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              </div>
              <p className="text-2xl font-bold text-slate-900 mt-2">
                {overview.onTimeSubmissionRate ?? 0}%
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-sm text-slate-500">Điểm TB toàn trường</p>
                <Award className="w-5 h-5 text-amber-500" />
              </div>
              <p className="text-2xl font-bold text-slate-900 mt-2">
                {overview.schoolAverage ?? '—'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Tổng hợp theo khối */}
            <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-sm">
              <h2 className="text-base font-semibold text-slate-900 mb-4 flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-blue-600" />
                Thống kê sĩ số theo khối
              </h2>
              {gradeSummary.length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">Chưa có dữ liệu khối lớp.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead>
                      <tr className="border-b border-slate-100 text-xs uppercase text-slate-500">
                        <th className="py-2.5 pr-4">Khối</th>
                        <th className="py-2.5 px-4 text-right">Số lớp</th>
                        <th className="py-2.5 pl-4 text-right">Tổng sĩ số</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {gradeSummary.map((g, idx) => (
                        <tr key={g.gradeId || idx}>
                          <td className="py-2.5 pr-4 font-medium text-slate-900">{g.gradeName}</td>
                          <td className="py-2.5 px-4 text-right text-slate-600">{g.classCount}</td>
                          <td className="py-2.5 pl-4 text-right font-semibold text-blue-700">
                            {g.totalStudents}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Hiệu suất theo môn học */}
            <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-sm">
              <h2 className="text-base font-semibold text-slate-900 mb-4">
                Kết quả học tập theo môn học
              </h2>
              {subjectPerformance.length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">Chưa có dữ liệu điểm môn học.</p>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead>
                        <tr className="border-b border-slate-100 text-xs uppercase text-slate-500">
                          <th className="py-2.5 pr-4">Môn học</th>
                          <th className="py-2.5 px-4 text-right">Đầu điểm</th>
                          <th className="py-2.5 px-4 text-right">Điểm TB</th>
                          <th className="py-2.5 pl-4 text-right">Tỷ lệ đạt (≥5)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {subjectPerformance
                          .slice((subjectPage - 1) * 10, subjectPage * 10)
                          .map((sub, idx) => (
                            <tr key={sub.subjectId || idx}>
                              <td className="py-2.5 pr-4 font-medium text-slate-900">
                                {sub.subjectName}
                              </td>
                              <td className="py-2.5 px-4 text-right text-slate-600">
                                {sub.recordCount}
                              </td>
                              <td className="py-2.5 px-4 text-right font-semibold text-slate-900">
                                {sub.averageScore ?? '—'}
                              </td>
                              <td className="py-2.5 pl-4 text-right text-emerald-700 font-medium">
                                {sub.passRate}%
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="-mx-6 -mb-6 mt-4">
                    <AdminPagination
                      page={subjectPage}
                      total={subjectPerformance.length}
                      pageSize={10}
                      onPageChange={setSubjectPage}
                      itemLabel="môn học"
                    />
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Báo cáo chi tiết theo lớp */}
          <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900 mb-4">
              Báo cáo tổng hợp theo lớp học
            </h2>
            {classReports.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">Chưa có lớp học nào.</p>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead>
                      <tr className="border-b border-slate-100 text-xs uppercase text-slate-500">
                        <th className="py-3 px-3">Lớp</th>
                        <th className="py-3 px-3">Khối</th>
                        <th className="py-3 px-3">GVCN</th>
                        <th className="py-3 px-3 text-right">Sĩ số</th>
                        <th className="py-3 px-3 text-right">Điểm TB</th>
                        <th className="py-3 px-3 text-right">Tỷ lệ đạt</th>
                        <th className="py-3 px-3">Xếp loại</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {classReports
                        .slice((classPage - 1) * classPageSize, classPage * classPageSize)
                        .map((cls) => (
                          <tr key={cls.classId} className="hover:bg-slate-50/70">
                            <td className="py-3 px-3 font-semibold text-slate-900">{cls.className}</td>
                            <td className="py-3 px-3 text-slate-600">{cls.gradeName}</td>
                            <td className="py-3 px-3 text-slate-600">{cls.homeroomTeacherName}</td>
                            <td className="py-3 px-3 text-right">{cls.studentCount}</td>
                            <td className="py-3 px-3 text-right font-bold text-slate-900">
                              {cls.averageScore ?? '—'}
                            </td>
                            <td className="py-3 px-3 text-right">
                              {cls.passRate !== null ? `${cls.passRate}%` : '—'}
                            </td>
                            <td className="py-3 px-3">{cls.academicPerformance}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
                <div className="-mx-6 -mb-6 mt-4">
                  <AdminPagination
                    page={classPage}
                    total={classReports.length}
                    pageSize={classPageSize}
                    onPageChange={setClassPage}
                    onPageSizeChange={(size) => {
                      setClassPageSize(size)
                      setClassPage(1)
                    }}
                    itemLabel="lớp học"
                  />
                </div>
              </>
            )}
          </div>
        </>
      )}
    </div>
  )
}

export default AdminReportsPage

