import { useState, useEffect } from 'react'
import { Outlet } from 'react-router-dom'
import Header from '@/components/common/Header'
import Sidebar from '@/components/common/Sidebar'
import { useAuth } from '@/context/useAuth'
import { GraduationCap, X } from 'lucide-react'

/**
 * ShellLayout / DashboardLayout: Bố cục giao diện chính cho các trang quản trị và vai trò.
 * - Hỗ trợ Responsive đa nền tảng (Desktop, Tablet, Mobile).
 * - Cố định Sidebar bên trái trên màn hình Desktop/Tablet (md: trở lên).
 * - Hỗ trợ Hamburger và Drawer trượt ra trên thiết bị di động.
 * - Tự động đóng Drawer khi click chọn menu, click backdrop, hoặc nhấn phím Escape.
 */
export const DashboardLayout = () => {
  const { user } = useAuth()
  const isAdmin = user?.role === 'admin'
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false)

  // Lắng nghe phím Escape để đóng Drawer
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsMobileSidebarOpen(false)
      }
    }

    if (isMobileSidebarOpen) {
      window.addEventListener('keydown', handleKeyDown)
      // Khóa scroll body khi Drawer đang mở
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = ''
    }

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = ''
    }
  }, [isMobileSidebarOpen])

  return (
    <div
      data-role={user?.role || 'guest'}
      className={`min-h-screen flex flex-col overflow-x-clip ${
        isAdmin ? 'admin-shell bg-slate-200/90' : 'bg-slate-100'
      }`}
    >
      {/* Top Header kèm nút Hamburger cho thiết bị di động */}
      <Header
        onToggleSidebar={() => setIsMobileSidebarOpen((prev) => !prev)}
        isSidebarOpen={isMobileSidebarOpen}
      />

      <div className="flex flex-1 min-w-0 relative">
        {/* Sidebar cố định (sticky) trên Desktop (md: trở lên) cho mọi vai trò */}
        <div className="hidden md:block shrink-0 sticky top-16 h-[calc(100vh-4rem)] self-start">
          <Sidebar />
        </div>

        {/* Mobile Sidebar Drawer Overlay & Panel */}
        {isMobileSidebarOpen && (
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-40 md:hidden transition-opacity"
            onClick={() => setIsMobileSidebarOpen(false)}
            aria-hidden="true"
            data-testid="sidebar-backdrop"
          />
        )}

        {/* Mobile Drawer */}
        <div
          className={`fixed inset-y-0 left-0 w-72 max-w-[85vw] z-50 shadow-2xl flex flex-col md:hidden transform transition-transform duration-300 ease-in-out ${
            isAdmin ? 'bg-slate-900 text-slate-100' : 'bg-white'
          } ${
            isMobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
          role="dialog"
          aria-modal="true"
          aria-label="Menu điều hướng di động"
        >
          {/* Drawer Header */}
          <div
            className={`flex items-center justify-between p-4 border-b ${
              isAdmin ? 'border-slate-800' : 'border-slate-200'
            }`}
          >
            <div
              className={`flex items-center gap-2 font-bold text-lg ${
                isAdmin ? 'text-indigo-400' : 'text-blue-600'
              }`}
            >
              <div
                className={`text-white p-1.5 rounded-xl shadow-md ${
                  isAdmin ? 'bg-indigo-600' : 'bg-blue-600'
                }`}
              >
                <GraduationCap className="w-5 h-5" />
              </div>
              <span>
                Edu<span className={isAdmin ? 'text-white' : 'text-slate-800'}>LMS</span>
              </span>
            </div>

            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(false)}
              data-testid="close-drawer-button"
              className={`p-2 rounded-lg transition-colors focus:outline-hidden ${
                isAdmin
                  ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                  : 'text-slate-400 hover:text-slate-600 hover:bg-slate-100'
              }`}
              aria-label="Đóng menu"
              title="Đóng menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Drawer Content */}
          <div className="flex-1 overflow-y-auto">
            <Sidebar
              isMobile={true}
              onItemClick={() => setIsMobileSidebarOpen(false)}
            />
          </div>
        </div>

        {/* Main Content Area */}
        <main className="flex-1 min-w-0 p-3 sm:p-6 lg:p-8 overflow-y-auto w-full">
          {isAdmin ? (
            <div className="max-w-7xl mx-auto w-full">
              <Outlet />
            </div>
          ) : (
            <Outlet />
          )}
        </main>
      </div>
    </div>
  )
}

export const ShellLayout = DashboardLayout
export default DashboardLayout
