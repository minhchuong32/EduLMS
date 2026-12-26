import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { AdminGradebookPage } from '@/features/admin/AdminGradebookPage'
import gradebookApi from '@/api/gradebookApi'

vi.mock('@/api/gradebookApi', () => ({
  default: {
    getAdminStudentGradebooks: vi.fn(),
    getAdminStudentGradebookDetail: vi.fn(),
  },
}))

const mockStudentsResponse = {
  data: {
    students: [
      {
        student: { _id: 's1', fullName: 'Nguyễn Văn An', userCode: 'HS001' },
        classInfo: { _id: 'c1', name: '10A1', academicYear: '2025-2026' },
        academicYear: '2025-2026',
        subjectCount: 2,
        hk1Average: 8.8,
        hk2Average: 9.1,
        yearAverage: 9.0,
        academicPerformance: 'Giỏi',
      },
      {
        student: { _id: 's2', fullName: 'Trần Thị Bình', userCode: 'HS002' },
        classInfo: { _id: 'c1', name: '10A1', academicYear: '2025-2026' },
        academicYear: '2025-2026',
        subjectCount: 1,
        hk1Average: 7.5,
        hk2Average: null,
        yearAverage: null,
        academicPerformance: null,
      },
    ],
    selectedAcademicYear: '2025-2026',
    availableAcademicYears: ['2025-2026', '2024-2025'],
    stats: {
      totalStudents: 2,
      gradedStudents: 1,
      overallYearAverage: 9.0,
      excellentCount: 1,
      goodCount: 0,
      averageCount: 0,
      belowAverageCount: 0,
    },
    filters: {
      grades: [{ _id: 'g10', name: 'Khối 10', level: 10 }],
      classes: [
        { _id: 'c1', name: '10A1', academicYear: '2025-2026', grade: { _id: 'g10', level: 10 } },
      ],
    },
    pagination: { page: 1, limit: 15, total: 2, totalPages: 1 },
  },
}

const mockStudentDetailResponse = {
  data: {
    student: { _id: 's1', fullName: 'Nguyễn Văn An', userCode: 'HS001' },
    classInfo: { _id: 'c1', name: '10A1', academicYear: '2025-2026' },
    academicYear: '2025-2026',
    summary: {
      subjectCount: 1,
      hk1Average: 8.8,
      hk2Average: 9.1,
      yearAverage: 9.0,
      academicPerformance: 'Giỏi',
    },
    subjects: [
      {
        subject: { _id: 'sub1', name: 'Toán học', code: 'TOAN' },
        teacher: { fullName: 'Thầy Nguyễn Văn Toán' },
        components: {
          HK1: { oral: [9], '15min': [8.5], regular: [], '45min': [8.5], midterm: [9], final: [9] },
          HK2: { oral: [9], '15min': [9], regular: [], '45min': [9], midterm: [9], final: [9.5] },
          ALL: { oral: [9, 9], '15min': [8.5, 9], regular: [], '45min': [8.5, 9], midterm: [9, 9], final: [9, 9.5] },
        },
        hk1Average: 8.8,
        hk2Average: 9.1,
        yearAverage: 9.0,
        academicPerformance: 'Giỏi',
        notes: ['Học tập chăm chỉ'],
      },
    ],
  },
}

describe('AdminGradebookPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    gradebookApi.getAdminStudentGradebooks.mockResolvedValue(mockStudentsResponse)
    gradebookApi.getAdminStudentGradebookDetail.mockResolvedValue(mockStudentDetailResponse)
  })

  it('hiển thị bảng danh sách học sinh toàn trường (1 hàng/HS), điểm cả năm và lọc theo năm học', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <AdminGradebookPage />
      </MemoryRouter>
    )

    expect(screen.getByText('Sổ điểm học sinh toàn trường')).toBeInTheDocument()

    await waitFor(() => {
      expect(screen.getByText('Nguyễn Văn An')).toBeInTheDocument()
      expect(screen.getByText('Trần Thị Bình')).toBeInTheDocument()
      expect(screen.getByText('Giỏi')).toBeInTheDocument()
    })

    const yearSelect = screen.getByLabelText('Chọn năm học')
    await user.selectOptions(yearSelect, '2024-2025')

    await waitFor(() => {
      expect(gradebookApi.getAdminStudentGradebooks).toHaveBeenCalledWith(
        expect.objectContaining({ academicYear: '2024-2025' })
      )
    })
  })

  it('click vào học sinh mở Modal chi tiết bảng điểm tổng thể các môn và đóng được bằng phím Escape', async () => {
    render(
      <MemoryRouter>
        <AdminGradebookPage />
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getByTestId('student-grade-row-s1')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByTestId('student-grade-row-s1'))

    await waitFor(() => {
      expect(screen.getByTestId('student-gradebook-detail-modal')).toBeInTheDocument()
      expect(screen.getByText(/Bảng điểm tổng thể — Nguyễn Văn An/)).toBeInTheDocument()
      expect(screen.getByText('Toán học')).toBeInTheDocument()
      expect(screen.getByText('Học tập chăm chỉ')).toBeInTheDocument()
    })

    // Đóng modal bằng phím Escape
    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => {
      expect(screen.queryByTestId('student-gradebook-detail-modal')).not.toBeInTheDocument()
    })
  })
})
