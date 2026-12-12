import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import ErrorBoundary from '@/components/common/ErrorBoundary'
import { ToastProvider, useToast } from '@/context/ToastContext'

const BrokenComponent = () => {
  throw new Error('Render crash test')
}

const ToastTrigger = () => {
  const toast = useToast()
  return (
    <div>
      <button type="button" onClick={() => toast.success('Lưu thành công!')}>
        Trigger Success
      </button>
      <button type="button" onClick={() => toast.error('Có lỗi xảy ra!')}>
        Trigger Error
      </button>
    </div>
  )
}

describe('ErrorBoundary & ToastProvider', () => {
  it('ErrorBoundary bắt lỗi render và hiển thị giao diện fallback an toàn', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => { })
    render(
      <ErrorBoundary>
        <BrokenComponent />
      </ErrorBoundary>
    )
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(screen.getByText(/Đã xảy ra sự cố hiển thị/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Tải lại trang/i })).toBeInTheDocument()
    spy.mockRestore()
  })

  it('ToastProvider hiển thị toast success/error và cho phép đóng', () => {
    render(
      <ToastProvider>
        <ToastTrigger />
      </ToastProvider>
    )

    fireEvent.click(screen.getByRole('button', { name: /Trigger Success/i }))
    expect(screen.getByText('Lưu thành công!')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Trigger Error/i }))
    expect(screen.getByText('Có lỗi xảy ra!')).toBeInTheDocument()

    const closeButtons = screen.getAllByRole('button', { name: /Đóng thông báo/i })
    fireEvent.click(closeButtons[0])
    expect(screen.queryByText('Lưu thành công!')).not.toBeInTheDocument()
  })
})

