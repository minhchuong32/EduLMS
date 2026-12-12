import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import UsersManagementPage from '@/features/admin/UsersManagementPage'
import AdminReportsPage from '@/features/admin/AdminReportsPage'
import adminApi from '@/api/adminApi'

vi.mock('@/api/adminApi', () => ({
  default: {
    getUsers: vi.fn(),
    createUser: vi.fn(),
    updateUser: vi.fn(),
    resetUserPassword: vi.fn(),
    deleteUser: vi.fn(),
    getReports: vi.fn(),
    exportReportsCsv: vi.fn(),
  },
}))

describe('Admin UsersManagementPage & AdminReportsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('UsersManagementPage hiển thị danh sách người dùng và cho phép tạo tài khoản mới kèm mật khẩu tạm', async () => {
    adminApi.getUsers.mockResolvedValue({
      data: {
        data: {
          users: [
            {
              _id: 'u1',
              fullName: 'Nguyễn Văn A',
              email: 'nva@edulms.test',
              userCode: 'HS001',
              role: 'student',
              className: '10A1',
              isActivated: true,
            },
          ],
          pagination: { page: 1, limit: 15, total: 1, totalPages: 1 },
          summary: { total: 1, admin: 0, teacher: 0, student: 1, parent: 0, activated: 1 },
        },
      },
    })
    adminApi.createUser.mockResolvedValue({
      data: {
        data: {
          user: { _id: 'u2', userCode: 'GV001', email: 'gv@edulms.test' },
          temporaryPassword: 'TempPass999!',
        },
      },
    })

    render(
      <MemoryRouter>
        <UsersManagementPage />
      </MemoryRouter>
    )

    expect(screen.getByTestId('users-loading')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByText('Nguyễn Văn A')).toBeInTheDocument())
    expect(screen.getByText('HS001')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Thêm người dùng/i }))
    const inputs = screen.getAllByRole('textbox')
    fireEvent.change(inputs[1], { target: { value: 'Trần Thị Giáo' } })
    fireEvent.change(inputs[2], { target: { value: 'GV001' } })

    // Email sai định dạng bị chặn trước khi gọi API
    fireEvent.change(inputs[3], { target: { value: 'email-khong-hop-le' } })
    fireEvent.click(screen.getByRole('button', { name: /Tạo tài khoản/i }))
    expect(screen.getByRole('alert')).toHaveTextContent(/email không hợp lệ/i)
    expect(adminApi.createUser).not.toHaveBeenCalled()

    // SĐT sai định dạng bị chặn trước khi gọi API
    fireEvent.change(inputs[3], { target: { value: 'gv@edulms.test' } })
    fireEvent.change(inputs[5], { target: { value: '12345' } })
    fireEvent.click(screen.getByRole('button', { name: /Tạo tài khoản/i }))
    expect(screen.getByRole('alert')).toHaveTextContent(/Số điện thoại không hợp lệ/i)
    expect(adminApi.createUser).not.toHaveBeenCalled()

    // Dữ liệu hợp lệ -> gọi API thành công
    fireEvent.change(inputs[5], { target: { value: '0912345678' } })
    fireEvent.click(screen.getByRole('button', { name: /Tạo tài khoản/i }))

    await waitFor(() => expect(adminApi.createUser).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByText('TempPass999!')).toBeInTheDocument())
  })

  it('AdminReportsPage hiển thị thống kê khối/môn/lớp và xử lý lỗi khi API thất bại', async () => {
    adminApi.getReports.mockRejectedValueOnce(new Error('Lỗi tải báo cáo'))
    render(
      <MemoryRouter>
        <AdminReportsPage />
      </MemoryRouter>
    )

    await waitFor(() => expect(screen.getByText('Lỗi tải báo cáo')).toBeInTheDocument())

    adminApi.getReports.mockResolvedValueOnce({
      data: {
        data: {
          filters: { academicYears: ['2025-2026'] },
          overview: {
            totalClasses: 2,
            totalAssignments: 10,
            onTimeSubmissionRate: 92,
            schoolAverage: 8.4,
          },
          gradeSummary: [{ gradeId: 'g10', gradeName: 'Khối 10', classCount: 2, totalStudents: 70 }],
          subjectPerformance: [
            { subjectId: 's1', subjectName: 'Toán', recordCount: 40, averageScore: 8.4, passRate: 95 },
          ],
          classReports: [
            {
              classId: 'c1',
              className: '10A1',
              gradeName: 'Khối 10',
              homeroomTeacherName: 'Cô Lan',
              studentCount: 35,
              averageScore: 8.6,
              passRate: 100,
              academicPerformance: 'Giỏi',
            },
          ],
        },
      },
    })

    fireEvent.click(screen.getByRole('button', { name: /Thử lại/i }))
    await waitFor(() => expect(screen.getByText('10A1')).toBeInTheDocument())
    expect(screen.getByText('Toán')).toBeInTheDocument()
    expect(screen.getByText('92%')).toBeInTheDocument()

    // Kiểm tra xuất CSV khi axiosClient interceptor trả trực tiếp Blob
    const csvBlob = new Blob(['\uFEFF"Hạng","Lớp"\r\n"1","10A1"'], {
      type: 'text/csv;charset=utf-8;',
    })
    adminApi.exportReportsCsv.mockResolvedValueOnce(csvBlob)
    const createObjectUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-csv')
    const revokeObjectUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})

    fireEvent.click(screen.getByRole('button', { name: /Xuất CSV/i }))
    await waitFor(() => expect(adminApi.exportReportsCsv).toHaveBeenCalledTimes(1))
    expect(createObjectUrlSpy).toHaveBeenCalledWith(csvBlob)

    createObjectUrlSpy.mockRestore()
    revokeObjectUrlSpy.mockRestore()
  })
})

