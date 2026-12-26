import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import AnnouncementsPage from '@/features/announcements/AnnouncementsPage'
import announcementApi from '@/api/announcementApi'
import * as useAuthModule from '@/context/useAuth'

vi.mock('@/context/useAuth')
vi.mock('@/api/announcementApi', () => ({
  default: {
    getUnreadCount: vi.fn(),
    getInbox: vi.fn(),
    getSent: vi.fn(),
    getAudienceOptions: vi.fn(),
    createAnnouncement: vi.fn(),
    updateAnnouncement: vi.fn(),
    recallAnnouncement: vi.fn(),
    getDetail: vi.fn(),
    markAsRead: vi.fn(),
    getRecipients: vi.fn(),
  },
}))

describe('AnnouncementsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    announcementApi.getUnreadCount.mockResolvedValue({ data: { unreadCount: 1 } })
  })

  it('Học sinh chỉ thấy hộp thư đến (không có nút soạn) và mở xem chi tiết thông báo', async () => {
    vi.spyOn(useAuthModule, 'useAuth').mockReturnValue({
      user: { id: 'hs1', fullName: 'Nguyễn Văn An', role: 'student' },
    })

    announcementApi.getInbox.mockResolvedValue({
      data: {
        announcements: [
          {
            _id: 'a1',
            title: 'Lịch thi cuối kỳ I',
            content: 'Các em xem lịch thi chi tiết tại bảng tin.',
            priority: 'important',
            isPinned: true,
            editedAt: '2026-12-20T08:00:00.000Z',
            isRead: false,
            sender: { fullName: 'Ban Giám Hiệu' },
            sentAt: '2026-12-19T08:00:00.000Z',
          },
        ],
        pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
      },
    })
    announcementApi.getDetail.mockResolvedValue({
      data: {
        _id: 'a1',
        title: 'Lịch thi cuối kỳ I',
        content: 'Các em xem lịch thi chi tiết tại bảng tin.',
        priority: 'important',
        isPinned: true,
        editedAt: '2026-12-20T08:00:00.000Z',
        isRead: true,
        readAt: '2026-12-26T09:00:00.000Z',
        sender: { fullName: 'Ban Giám Hiệu' },
      },
    })

    render(
      <MemoryRouter>
        <AnnouncementsPage />
      </MemoryRouter>
    )

    expect(screen.queryByTestId('compose-announcement-btn')).not.toBeInTheDocument()

    await waitFor(() => {
      expect(screen.getByText('Lịch thi cuối kỳ I')).toBeInTheDocument()
    })
    expect(screen.getByText('(Đã chỉnh sửa)')).toBeInTheDocument()

    fireEvent.click(screen.getByText('Lịch thi cuối kỳ I'))
    await waitFor(() => {
      expect(announcementApi.getDetail).toHaveBeenCalledWith('a1')
    })
  })

  it('Admin mở modal soạn và gửi thông báo toàn hệ thống thành công', async () => {
    vi.spyOn(useAuthModule, 'useAuth').mockReturnValue({
      user: { id: 'ad1', fullName: 'Quản trị viên', role: 'admin' },
    })

    announcementApi.getSent.mockResolvedValue({
      data: {
        announcements: [],
        pagination: { page: 1, limit: 10, total: 0, totalPages: 1 },
      },
    })
    announcementApi.getAudienceOptions.mockResolvedValue({ data: { classes: [] } })
    announcementApi.createAnnouncement.mockResolvedValue({
      data: { _id: 'a2', title: 'Thông báo nghỉ lễ', status: 'sent' },
    })

    render(
      <MemoryRouter>
        <AnnouncementsPage />
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getByTestId('compose-announcement-btn')).toBeInTheDocument()
    })
    fireEvent.click(screen.getByTestId('compose-announcement-btn'))

    await waitFor(() => {
      expect(screen.getByPlaceholderText(/Ví dụ: Thông báo lịch kiểm tra/i)).toBeInTheDocument()
    })
    fireEvent.change(screen.getByPlaceholderText(/Ví dụ: Thông báo lịch kiểm tra/i), {
      target: { value: 'Thông báo nghỉ lễ' },
    })
    fireEvent.change(screen.getByPlaceholderText(/Nhập nội dung thông báo chi tiết/i), {
      target: { value: 'Toàn trường nghỉ lễ theo quy định.' },
    })
    fireEvent.click(screen.getByTestId('submit-send-announcement-btn'))

    await waitFor(() => {
      expect(announcementApi.createAnnouncement).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Thông báo nghỉ lễ',
          status: 'sent',
          targetScope: 'system',
        })
      )
    })
  })
})

