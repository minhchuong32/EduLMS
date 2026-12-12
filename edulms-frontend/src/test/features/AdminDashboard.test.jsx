import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import AdminDashboard from '@/features/admin/AdminDashboard'
import academicApi from '@/api/academicApi'

vi.mock('@/api/academicApi', () => ({
  default: {
    getAdminDashboardStats: vi.fn(),
  },
}))

vi.mock('react-chartjs-2', () => ({
  Bar: ({ data }) => (
    <div data-testid="mock-chartjs-bar">
      {JSON.stringify(data?.labels || [])}
    </div>
  ),
}))

describe('AdminDashboard Component', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('hiển thị loading state rồi render metric cards, biểu đồ Chart.js và bảng xếp hạng lớp', async () => {
    academicApi.getAdminDashboardStats.mockResolvedValue({
      data: {
        overview: {
          totalUsers: 120,
          totalTeachers: 15,
          totalStudents: 95,
          totalParents: 8,
          activeClasses: 4,
          totalAssignments: 18,
          schoolAverage: 8.4,
        },
        monthlyStats: [
          { label: 'T11/2026', onTimeRate: 90, averageScore: 8.2 },
          { label: 'T12/2026', onTimeRate: 95, averageScore: 8.6 },
        ],
        classRankings: [
          {
            rank: 1,
            classId: 'c1',
            className: '10A1',
            gradeName: 'Khối 10',
            homeroomTeacherName: 'Cô Lan',
            studentCount: 35,
            averageScore: 8.9,
            academicPerformance: 'Giỏi',
          },
        ],
        systemStatus: { database: 'connected', cloudinary: true },
      },
    })

    render(<AdminDashboard />)
    expect(screen.getByTestId('admin-dashboard-loading')).toBeInTheDocument()

    await waitFor(() => {
      expect(screen.getByText('120')).toBeInTheDocument()
    })

    expect(screen.getByText('8.4')).toBeInTheDocument()
    expect(screen.getByTestId('mock-chartjs-bar')).toHaveTextContent('T11/2026')
    expect(screen.getByText('10A1')).toBeInTheDocument()
    expect(screen.getByText('Cô Lan')).toBeInTheDocument()
    expect(screen.getByText('Hoạt động tốt')).toBeInTheDocument()
  })

  it('hiển thị empty state khi chưa có dữ liệu tháng và lớp học', async () => {
    academicApi.getAdminDashboardStats.mockResolvedValue({
      data: {
        overview: {
          totalUsers: 1,
          totalTeachers: 0,
          totalStudents: 0,
          activeClasses: 0,
          schoolAverage: null,
        },
        monthlyStats: [],
        classRankings: [],
        systemStatus: { database: 'connected', cloudinary: false },
      },
    })

    render(<AdminDashboard />)

    await waitFor(() => {
      expect(screen.getByText(/Chưa có dữ liệu thống kê theo tháng/i)).toBeInTheDocument()
    })
    expect(screen.getByText(/Chưa có lớp học nào để xếp hạng/i)).toBeInTheDocument()
  })

  it('hiển thị error state và cho phép thử lại khi API lỗi', async () => {
    academicApi.getAdminDashboardStats.mockRejectedValueOnce({
      message: 'Lỗi kết nối máy chủ',
    })

    render(<AdminDashboard />)

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Lỗi kết nối máy chủ')
    })

    academicApi.getAdminDashboardStats.mockResolvedValueOnce({
      data: {
        overview: { totalUsers: 5 },
        monthlyStats: [],
        classRankings: [],
        systemStatus: { database: 'connected', cloudinary: false },
      },
    })

    fireEvent.click(screen.getByRole('button', { name: /Thử lại/i }))
    await waitFor(() => {
      expect(screen.getByText('5')).toBeInTheDocument()
    })
  })
})

