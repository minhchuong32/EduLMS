import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import ClassPlacementPage from '@/features/admin/ClassPlacementPage'
import placementApi from '@/api/placementApi'

vi.mock('react-chartjs-2', () => ({
  Bar: () => <div data-testid="score-distribution-chart">ChartMock</div>,
}))

vi.mock('@/api/placementApi', () => ({
  default: {
    downloadTemplate: vi.fn(),
    listBatches: vi.fn(),
    createBatch: vi.fn(),
    getBatchDetail: vi.fn(),
    updateBatch: vi.fn(),
    deleteBatch: vi.fn(),
    previewImport: vi.fn(),
    importStudents: vi.fn(),
    arrangeBatch: vi.fn(),
    updateDetail: vi.fn(),
    applyBatch: vi.fn(),
    exportBatch: vi.fn(),
  },
}))

const MOCK_BATCH = {
  _id: 'batch-1',
  name: 'Đợt xếp lớp Khối 10',
  academicYear: '2026-2027',
  gradeLevel: 10,
  status: 'arranged',
  seed: 202601,
  plannedClasses: [
    { name: '10A1', combination: 'KHTN', capacity: 40, room: 'P101' },
    { name: '10A2', combination: 'KHXH', capacity: 40, room: 'P102' },
  ],
}

const MOCK_DETAIL_PAYLOAD = {
  batch: MOCK_BATCH,
  details: [
    {
      _id: 'd1',
      examCode: '010001',
      fullName: 'Nguyễn Văn An',
      gender: 'male',
      totalScore: 43.5,
      wish1: 'KHTN',
      wish2: 'KHXH',
      wish3: '',
      assignedClassName: '10A1',
      matchedWish: 1,
      isLocked: false,
      unassignedReason: '',
    },
    {
      _id: 'd2',
      examCode: '010002',
      fullName: 'Trần Thị Bình',
      gender: 'female',
      totalScore: 41.0,
      wish1: 'KHXH',
      wish2: 'KHTN',
      wish3: '',
      assignedClassName: null,
      matchedWish: null,
      isLocked: false,
      unassignedReason: 'Hết chỗ',
    },
  ],
  stats: {
    totalStudents: 2,
    assignedCount: 1,
    unassignedCount: 1,
    lockedCount: 0,
    classStats: [
      {
        className: '10A1',
        combination: 'KHTN',
        capacity: 40,
        count: 1,
        avgScore: 43.5,
        minScore: 43.5,
        maxScore: 43.5,
        maleCount: 1,
        femaleCount: 0,
        wish1Count: 1,
        wish2Count: 0,
        wish3Count: 0,
      },
    ],
    scoreDistribution: [{ label: '40–50', count: 2 }],
  },
}

const renderPage = () =>
  render(
    <MemoryRouter>
      <ClassPlacementPage />
    </MemoryRouter>
  )

describe('ClassPlacementPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('hiển thị trạng thái loading và báo lỗi khi không tải được danh sách đợt', async () => {
    placementApi.listBatches.mockRejectedValueOnce(new Error('Lỗi kết nối máy chủ'))
    renderPage()

    expect(screen.getByText(/Đang tải danh sách đợt/i)).toBeInTheDocument()
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Lỗi kết nối máy chủ')
    })
  })

  it('thực hiện đủ luồng wizard 4 bước: tạo đợt -> ánh xạ & nhập file -> xếp lớp, chuyển lớp tay & ghim -> áp dụng', async () => {
    placementApi.listBatches.mockResolvedValue({ data: { batches: [] } })
    placementApi.createBatch.mockResolvedValue({ data: { ...MOCK_BATCH, status: 'draft' } })
    placementApi.getBatchDetail.mockResolvedValue({
      data: { ...MOCK_DETAIL_PAYLOAD, batch: { ...MOCK_BATCH, status: 'draft' }, details: [] },
    })
    placementApi.previewImport.mockResolvedValue({
      data: {
        fileName: 'mau.xlsx',
        totalRows: 2,
        headers: ['SBD', 'Họ và tên', 'Tổng điểm', 'NV1'],
        sampleRows: [],
        suggestedMapping: { examCode: 'SBD', fullName: 'Họ và tên', totalScore: 'Tổng điểm', wish1: 'NV1' },
      },
    })
    placementApi.importStudents.mockResolvedValue({
      data: { totalRows: 2, importedCount: 2, errorCount: 0, errors: [], warnings: [] },
    })
    placementApi.arrangeBatch.mockResolvedValue({ data: MOCK_DETAIL_PAYLOAD })
    placementApi.updateDetail.mockResolvedValueOnce({
      data: {
        detail: { ...MOCK_DETAIL_PAYLOAD.details[0], assignedClassName: '10A2', isLocked: false },
        stats: MOCK_DETAIL_PAYLOAD.stats,
      },
    })
    placementApi.updateDetail.mockResolvedValueOnce({
      data: {
        detail: { ...MOCK_DETAIL_PAYLOAD.details[0], assignedClassName: '10A2', isLocked: true },
        stats: MOCK_DETAIL_PAYLOAD.stats,
      },
    })
    placementApi.applyBatch.mockResolvedValue({
      message: 'Áp dụng thành công',
      data: {
        newlyApplied: 1,
        failedCount: 0,
        notifiedTeachers: 1,
        temporaryCredentials: [
          {
            examCode: '010001',
            fullName: 'Nguyễn Văn An',
            className: '10A1',
            email: '010001@student.edulms.local',
            temporaryPassword: 'TempPass@123',
          },
        ],
      },
    })

    renderPage()

    // Bước 1: Tạo đợt
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Tạo đợt & sang Bước 2/i })).toBeInTheDocument()
    })
    fireEvent.click(screen.getByRole('button', { name: /Tạo đợt & sang Bước 2/i }))

    // Bước 2: Tải file & ánh xạ cột
    await waitFor(() => {
      expect(screen.getByText(/Nhập danh sách học sinh trúng tuyển/i)).toBeInTheDocument()
    })

    placementApi.getBatchDetail.mockResolvedValue({ data: MOCK_DETAIL_PAYLOAD })
    const fileInput = screen.getByTestId('placement-file-input')
    const fakeFile = new File(['dummy'], 'mau.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    })
    fireEvent.change(fileInput, { target: { files: [fakeFile] } })

    await waitFor(() => {
      expect(screen.getByText(/Ánh xạ cột nhanh/i)).toBeInTheDocument()
    })
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận nhập vào đợt/i }))

    await waitFor(() => {
      expect(placementApi.importStudents).toHaveBeenCalledTimes(1)
    })

    // Sang Bước 3: Chạy xếp lớp, chuyển lớp tay và ghim
    fireEvent.click(screen.getByRole('button', { name: /Sang Bước 3: Xếp lớp/i }))
    await waitFor(() => {
      expect(screen.getByTestId('score-distribution-chart')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /Chạy lại|Chạy xếp lớp tự động/i }))
    await waitFor(() => {
      expect(placementApi.arrangeBatch).toHaveBeenCalledWith('batch-1', { seed: 202601 })
    })

    // Chuyển lớp thủ công bằng dropdown & bấm nút Ghim
    fireEvent.change(screen.getByLabelText(/Chuyển lớp cho Nguyễn Văn An/i), {
      target: { value: '10A2' },
    })
    await waitFor(() => {
      expect(placementApi.updateDetail).toHaveBeenCalledWith('batch-1', 'd1', {
        assignedClassName: '10A2',
      })
    })

    fireEvent.click(screen.getByLabelText(/Ghim lớp cho Nguyễn Văn An/i))
    await waitFor(() => {
      expect(placementApi.updateDetail).toHaveBeenCalledWith('batch-1', 'd1', {
        isLocked: true,
      })
    })

    // Sang Bước 4: Áp dụng chính thức & hiển thị nút tải file mật khẩu tạm
    fireEvent.click(screen.getByRole('button', { name: /Sang Bước 4: Áp dụng/i }))
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Áp dụng chính thức/i })).toBeInTheDocument()
    })
    fireEvent.click(screen.getByRole('button', { name: /Áp dụng chính thức/i }))

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Tải file mật khẩu tạm/i })).toBeInTheDocument()
    })
  })

  it('hỗ trợ chọn đợt có sẵn, lọc lớp rỗng, tải mẫu, xuất Excel và xóa đợt bản nháp', async () => {
    placementApi.listBatches.mockResolvedValue({
      data: { batches: [{ ...MOCK_BATCH, studentCount: 2 }] },
    })
    placementApi.getBatchDetail.mockResolvedValue({ data: MOCK_DETAIL_PAYLOAD })
    placementApi.downloadTemplate.mockResolvedValue(new Blob(['tpl']))
    placementApi.exportBatch.mockResolvedValue(new Blob(['exp']))
    placementApi.deleteBatch.mockResolvedValue({ data: { deleted: true } })

    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)
    const createUrlSpy = vi.spyOn(window.URL, 'createObjectURL').mockReturnValue('blob:mock')
    const revokeUrlSpy = vi.spyOn(window.URL, 'revokeObjectURL').mockImplementation(() => {})

    renderPage()

    await waitFor(() => {
      expect(screen.getByLabelText(/Đợt đang làm việc/i)).toBeInTheDocument()
    })

    fireEvent.change(screen.getByLabelText(/Đợt đang làm việc/i), {
      target: { value: 'batch-1' },
    })
    await waitFor(() => {
      expect(placementApi.getBatchDetail).toHaveBeenCalledWith('batch-1')
    })

    // Bước 3: lọc sang lớp chưa có HS (10A2) -> hiển thị trạng thái rỗng
    fireEvent.click(screen.getByRole('button', { name: /3\. Xếp lớp & tinh chỉnh/i }))
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /10A2 \(0\)/i })).toBeInTheDocument()
    })
    fireEvent.click(screen.getByRole('button', { name: /10A2 \(0\)/i }))
    expect(screen.getByText(/Không có học sinh nào trong danh sách này/i)).toBeInTheDocument()

    // Bước 2: tải file mẫu
    fireEvent.click(screen.getByRole('button', { name: /2\. Nhập file & ánh xạ/i }))
    fireEvent.click(screen.getByRole('button', { name: /Tải file Excel mẫu/i }))
    await waitFor(() => {
      expect(placementApi.downloadTemplate).toHaveBeenCalledTimes(1)
    })

    // Bước 4: xuất Excel bản nháp
    fireEvent.click(screen.getByRole('button', { name: /4\. Áp dụng & xuất file/i }))
    fireEvent.click(screen.getByRole('button', { name: /Xuất Excel \(Bản nháp\)/i }))
    await waitFor(() => {
      expect(placementApi.exportBatch).toHaveBeenCalledWith('batch-1')
    })

    // Bước 1: xóa đợt bản nháp
    fireEvent.click(screen.getByRole('button', { name: /1\. Khai báo đợt & lớp/i }))
    fireEvent.click(screen.getByRole('button', { name: /Xóa đợt/i }))
    await waitFor(() => {
      expect(placementApi.deleteBatch).toHaveBeenCalledWith('batch-1')
    })

    confirmSpy.mockRestore()
    createUrlSpy.mockRestore()
    revokeUrlSpy.mockRestore()
  })
})

