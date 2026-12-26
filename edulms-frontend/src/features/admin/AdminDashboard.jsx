import { useCallback, useEffect, useState } from 'react'
import {
  Users,
  GraduationCap,
  BookOpen,
  School,
  Award,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  BarChart3,
  Trophy,
} from 'lucide-react'
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js'
import { Bar } from 'react-chartjs-2'
import academicApi from '@/api/academicApi'
import AdminPagination from '@/components/admin/AdminPagination'

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend)

const PERFORMANCE_BADGE = {
  Giỏi: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Khá: 'bg-blue-50 text-blue-700 border-blue-200',
  'Trung bình': 'bg-amber-50 text-amber-700 border-amber-200',
  Yếu: 'bg-orange-50 text-orange-700 border-orange-200',
  Kém: 'bg-red-50 text-red-700 border-red-200',
}

export const AdminDashboard = () => {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [rankingPage, setRankingPage] = useState(1)
  const [rankingPageSize, setRankingPageSize] = useState(10)

  const fetchDashboardStats = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await academicApi.getAdminDashboardStats()
      const payload = res?.data?.data ?? res?.data ?? res
      setData(payload)
    } catch (err) {
      setError(
        err?.message || 'Không thể tải dữ liệu thống kê tổng quan hệ thống.'
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    academicApi
      .getAdminDashboardStats()
      .then((res) => {
        if (!active) return
        const payload = res?.data?.data ?? res?.data ?? res
        setData(payload)
        setError('')
      })
      .catch((err) => {
        if (!active) return
        setError(
          err?.message || 'Không thể tải dữ liệu thống kê tổng quan hệ thống.'
        )
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const overview = data?.overview || {}
  const monthlyStats = Array.isArray(data?.monthlyStats) ? data.monthlyStats : []
  const classRankings = Array.isArray(data?.classRankings)
    ? data.classRankings
    : []
  const systemStatus = data?.systemStatus || {}

  const metricCards = [
    {
      id: 'users',
      title: 'Tổng người dùng',
      value: overview.totalUsers ?? 0,
      icon: Users,
      color: 'bg-blue-600',
    },
    {
      id: 'teachers',
      title: 'Giáo viên',
      value: overview.totalTeachers ?? 0,
      icon: GraduationCap,
      color: 'bg-emerald-600',
    },
    {
      id: 'students',
      title: 'Học sinh',
      value: overview.totalStudents ?? 0,
      icon: BookOpen,
      color: 'bg-violet-600',
    },
    {
      id: 'classes',
      title: 'Lớp hoạt động',
      value: overview.activeClasses ?? 0,
      icon: School,
      color: 'bg-amber-500',
    },
    {
      id: 'average',
      title: 'Điểm TB toàn trường',
      value:
        overview.schoolAverage !== null && overview.schoolAverage !== undefined
          ? overview.schoolAverage
          : '—',
      icon: Award,
      color: 'bg-indigo-600',
    },
  ]

  const DATASET_STYLES = [
    { backgroundColor: 'rgba(37, 99, 235, 0.8)', borderRadius: 8 },
    { backgroundColor: 'rgba(16, 185, 129, 0.75)', borderRadius: 8 },
  ]

  const chartData =
    data?.chartData && Array.isArray(data.chartData.labels)
      ? {
          labels: data.chartData.labels,
          datasets: (data.chartData.datasets || []).map((ds, idx) => ({
            ...ds,
            ...(DATASET_STYLES[idx] || DATASET_STYLES[0]),
          })),
        }
      : {
          labels: monthlyStats.map((item) => item.label),
          datasets: [
            {
              label: 'Tỷ lệ nộp bài đúng hạn (%)',
              data: monthlyStats.map((item) => item.onTimeRate ?? 0),
              ...DATASET_STYLES[0],
            },
            {
              label: 'Điểm TB tháng (thang 100)',
              data: monthlyStats.map((item) =>
                item.averageScore !== null && item.averageScore !== undefined
                  ? Math.round(item.averageScore * 10)
                  : 0
              ),
              ...DATASET_STYLES[1],
            },
          ],
        }

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: 'top' },
    },
    scales: {
      y: {
        beginAtZero: true,
        max: 100,
        ticks: {
          callback: (val) => `${val}%`,
        },
      },
    },
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Cổng Quản trị hệ thống (Admin)
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Tổng quan người dùng, tình hình học tập theo tháng và xếp hạng lớp toàn trường
          </p>
        </div>

        <button
          type="button"
          onClick={fetchDashboardStats}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-xs disabled:opacity-50 w-fit"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Làm mới số liệu</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-red-800"
        >
          <div className="flex items-center gap-2.5 text-sm">
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={fetchDashboardStats}
            className="px-3.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold w-fit"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* Metric Cards */}
      {loading ? (
        <div
          data-testid="admin-dashboard-loading"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4"
        >
          {[1, 2, 3, 4, 5].map((idx) => (
            <div
              key={idx}
              className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs animate-pulse space-y-3"
            >
              <div className="h-3 bg-slate-200 rounded w-1/2" />
              <div className="h-7 bg-slate-200 rounded w-1/3" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {metricCards.map((stat) => {
            const Icon = stat.icon
            return (
              <div
                key={stat.id}
                className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between"
              >
                <div>
                  <p className="text-xs text-slate-500 font-medium">{stat.title}</p>
                  <p className="text-2xl font-extrabold text-slate-800 mt-1">
                    {stat.value}
                  </p>
                </div>
                <div className={`${stat.color} text-white p-3 rounded-xl shadow-sm`}>
                  <Icon className="w-5 h-5" />
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Biểu đồ học tập theo tháng + Trạng thái hệ thống */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-8 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="font-bold text-slate-900 text-base flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-blue-600" />
                <span>Thống kê học tập & nộp bài theo tháng</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Tỷ lệ nộp bài đúng hạn và điểm trung bình hàng tháng (hệ thống không sử dụng điểm danh)
              </p>
            </div>
          </div>

          {loading ? (
            <div className="h-64 rounded-xl bg-slate-100 animate-pulse" />
          ) : monthlyStats.length === 0 ? (
            <div className="h-64 rounded-xl border border-dashed border-slate-200 flex flex-col items-center justify-center text-center p-6">
              <BarChart3 className="w-8 h-8 text-slate-300 mb-2" />
              <p className="text-sm font-semibold text-slate-600">
                Chưa có dữ liệu thống kê theo tháng
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Dữ liệu sẽ hiển thị khi có bài nộp hoặc bản ghi điểm.
              </p>
            </div>
          ) : (
            <div className="h-64">
              <Bar data={chartData} options={chartOptions} />
            </div>
          )}
        </section>

        <section className="lg:col-span-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <h2 className="font-bold text-slate-900 text-base">
            Trạng thái hệ thống
          </h2>
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between p-3 bg-emerald-50 rounded-xl text-emerald-800">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="font-medium">Kết nối MongoDB</span>
              </div>
              <span className="font-bold text-emerald-700">
                {systemStatus.database === 'connected' ? 'Hoạt động tốt' : 'Chưa kết nối'}
              </span>
            </div>

            <div className="flex items-center justify-between p-3 bg-blue-50 rounded-xl text-blue-800">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                <span className="font-medium">Lưu trữ Cloudinary</span>
              </div>
              <span className="font-bold text-blue-700">
                {systemStatus.cloudinary ? 'Sẵn sàng' : 'Chưa cấu hình'}
              </span>
            </div>

            <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl text-slate-700">
              <span className="font-medium">Tổng số bài tập toàn trường</span>
              <span className="font-bold text-slate-900">
                {overview.totalAssignments ?? 0}
              </span>
            </div>

            <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl text-slate-700">
              <span className="font-medium">Tài khoản phụ huynh</span>
              <span className="font-bold text-slate-900">
                {overview.totalParents ?? 0}
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* Bảng thống kê / xếp hạng lớp theo điểm trung bình */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-6 border-b border-slate-100 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-slate-900 text-base flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-500" />
              <span>Bảng xếp hạng lớp theo điểm trung bình</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Xếp hạng các lớp đang hoạt động dựa trên điểm trung bình có hệ số
            </p>
          </div>
        </div>

        {loading ? (
          <div className="p-6 space-y-3 animate-pulse">
            {[1, 2, 3].map((row) => (
              <div key={row} className="h-10 bg-slate-100 rounded-xl" />
            ))}
          </div>
        ) : classRankings.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <School className="w-9 h-9 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">
              Chưa có lớp học nào để xếp hạng
            </p>
            <p className="text-xs text-slate-500">
              Vui lòng tạo lớp học và nhập sổ điểm để xem bảng xếp hạng.
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Hạng</th>
                    <th className="py-3 px-4">Lớp</th>
                    <th className="py-3 px-4">Khối</th>
                    <th className="py-3 px-4">GVCN</th>
                    <th className="py-3 px-4 text-right">Sĩ số</th>
                    <th className="py-3 px-4 text-right">Điểm TB</th>
                    <th className="py-3 px-4">Xếp loại</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {classRankings
                    .slice((rankingPage - 1) * rankingPageSize, rankingPage * rankingPageSize)
                    .map((item) => {
                      const badgeClass =
                        PERFORMANCE_BADGE[item.academicPerformance] ||
                        'bg-slate-100 text-slate-600 border-slate-200'
                      return (
                        <tr key={item.classId || item.className} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 font-bold text-slate-800">
                            #{item.rank}
                          </td>
                          <td className="py-3 px-4 font-semibold text-slate-900">
                            {item.className}
                          </td>
                          <td className="py-3 px-4 text-slate-600">{item.gradeName}</td>
                          <td className="py-3 px-4 text-slate-600">
                            {item.homeroomTeacherName}
                          </td>
                          <td className="py-3 px-4 text-right text-slate-700">
                            {item.studentCount}
                          </td>
                          <td className="py-3 px-4 text-right font-bold text-blue-700">
                            {item.averageScore !== null && item.averageScore !== undefined
                              ? item.averageScore
                              : '—'}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`inline-block px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${badgeClass}`}
                            >
                              {item.academicPerformance}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                </tbody>
              </table>
            </div>
            <AdminPagination
              page={rankingPage}
              total={classRankings.length}
              pageSize={rankingPageSize}
              onPageChange={setRankingPage}
              onPageSizeChange={(size) => {
                setRankingPageSize(size)
                setRankingPage(1)
              }}
              itemLabel="lớp học"
            />
          </>
        )}
      </section>
    </div>
  )
}

export default AdminDashboard
