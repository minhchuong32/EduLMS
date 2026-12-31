import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import GradingAnswerDetails from '@/features/teacher/GradingAnswerDetails'

describe('GradingAnswerDetails', () => {
  it('renders choices as readable answers', () => {
    render(<GradingAnswerDetails answer={{ selectedOption: 1, question: {
      type: 'single_choice', options: ['Hà Nội', 'Huế'], correctIndex: 0,
    } }} />)
    expect(screen.getByText('B. Huế')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Đáp án và gợi ý chấm'))
    expect(screen.getByText('A. Hà Nội')).toBeInTheDocument()
  })
  it('renders essay text and sample answer', () => {
    render(<GradingAnswerDetails answer={{ textAnswer: 'Bài viết', question: {
      type: 'essay', sampleAnswer: 'Ý chính',
    } }} />)
    expect(screen.getByText('Bài viết')).toBeInTheDocument()
    expect(screen.getByText('Ý chính')).toBeInTheDocument()
  })
})
