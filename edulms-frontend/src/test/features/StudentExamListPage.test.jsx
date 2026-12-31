import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import StudentExamListPage from '@/features/student/StudentExamListPage'
import examApi from '@/api/examApi'

vi.mock('@/api/examApi', () => ({
  default: {
    getExams: vi.fn(),
    getExamById: vi.fn(),
    submitExam: vi.fn(),
    getExamResult: vi.fn(),
  },
}))

const mockStudentExams = [
  {
    _id: 'exam_1',
    title: 'Kiểm tra 1 tiết Đại số',
    duration: 45,
    scoreWeight: 10,
    teachingAssignment: {
      class: { name: '10A1' },
      subject: { name: 'Toán học' },
    },
    questionIds: ['q_1', 'q_2'],
    hasSubmitted: false,
  },
  {
    _id: 'exam_2',
    title: 'Kiểm tra 15 phút Hình học',
    duration: 15,
    scoreWeight: 10,
    teachingAssignment: {
      class: { name: '10A1' },
      subject: { name: 'Hình học' },
    },
    questionIds: ['q_3'],
    hasSubmitted: true,
    attempt: {
      score: 10,
    },
  },
]

const mockStudentExamDetail = {
  _id: 'exam_1',
  title: 'Kiểm tra 1 tiết Đại số',
  duration: 45,
  scoreWeight: 10,
  hasSubmitted: false,
  teachingAssignment: {
    class: { name: '10A1' },
    subject: { name: 'Toán học' },
  },
  questionIds: [
    {
      _id: 'q_1',
      chapter: 'Chương 1',
      content: 'Tập hợp các số tự nhiên ký hiệu là gì?',
      options: ['N', 'Z', 'Q', 'R'],
      // Tuyệt đối không có correctIndex và explanation
    },
    {
      _id: 'q_2',
      chapter: 'Chương 1',
      content: 'Căn bậc hai của 9 bằng mấy?',
      options: ['1', '2', '3', '4'],
    },
  ],
}

const mockSubmitResult = {
  _id: 'attempt_1',
  score: 10,
  scoreWeight: 10,
  totalQuestions: 2,
  correctCount: 2,
  wrongCount: 0,
  unansweredCount: 0,
  exam: {
    title: 'Kiểm tra 1 tiết Đại số',
  },
  answers: [
    {
      question: {
        _id: 'q_1',
        chapter: 'Chương 1',
        content: 'Tập hợp các số tự nhiên ký hiệu là gì?',
        options: ['N', 'Z', 'Q', 'R'],
        correctIndex: 0,
        explanation: 'Ký hiệu N là Natural numbers',
      },
      selectedOption: 0,
      isCorrect: true,
    },
    {
      question: {
        _id: 'q_2',
        chapter: 'Chương 1',
        content: 'Căn bậc hai của 9 bằng mấy?',
        options: ['1', '2', '3', '4'],
        correctIndex: 2,
        explanation: '3 x 3 = 9',
      },
      selectedOption: 2,
      isCorrect: true,
    },
  ],
}

describe('StudentExamListPage Component Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    examApi.getExams.mockResolvedValue({
      data: { exams: mockStudentExams },
    })
    examApi.getExamById.mockResolvedValue({
      data: mockStudentExamDetail,
    })
    examApi.submitExam.mockResolvedValue({
      data: mockSubmitResult,
    })
    examApi.getExamResult.mockResolvedValue({
      data: mockSubmitResult,
    })
  })

  it('hiển thị danh sách các đề kiểm tra đã phát hành cho học sinh kèm trạng thái đã nộp / chưa làm', async () => {
    render(
      <MemoryRouter>
        <StudentExamListPage />
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getByText('Kiểm tra 1 tiết Đại số')).toBeInTheDocument()
      expect(screen.getByText('Kiểm tra 15 phút Hình học')).toBeInTheDocument()
    })

    expect(screen.getByText(/45 phút/i)).toBeInTheDocument()
    expect(screen.getByText(/2 câu hỏi/i)).toBeInTheDocument()
    expect(screen.getByText(/Toán học/i)).toBeInTheDocument()
    expect(screen.getByText(/Đã nộp bài/i)).toBeInTheDocument()
    expect(screen.getByText(/10 \/ 10 điểm/i)).toBeInTheDocument()
  })

  it('shows remaining attempts and retake action', async () => {
    examApi.getExams.mockResolvedValue({ data: { exams: [
      { ...mockStudentExams[0], maxAttempts: 2, attemptCount: 1, remainingAttempts: 1 }
    ] } })
    render(<MemoryRouter><StudentExamListPage /></MemoryRouter>)
    expect(await screen.findByRole('button', { name: /Thi lại/ })).toBeInTheDocument()
  })
})
