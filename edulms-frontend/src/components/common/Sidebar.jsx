import { useEffect, useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '@/context/useAuth'
import { getNavigationByRole } from '@/constants/navigation'
import { ROLE_LABELS, ROLE_BADGE_CLASSES } from '@/constants/roles'
import { Shield, Sparkles, LogOut } from 'lucide-react'
import LogoutConfirmModal from '@/components/common/LogoutConfirmModal'
import announcementApi from '@/api/announcementApi'

export const Sidebar = ({ onItemClick, isMobile = false }) => {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const role = user?.role || 'student'
  const items = getNavigationByRole(role)
  const roleLabel = ROLE_LABELS[role] || role
  const badgeClass =
    ROLE_BADGE_CLASSES[role] || 'bg-blue-100 text-blue-700 border-blue-200'

  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)
  const [unreadAnnouncements, setUnreadAnnouncements] = useState(0)

  const userId = user?._id || user?.userId || user?.id || null

  useEffect(() => {
    if (!userId || typeof announcementApi?.getUnreadCount !== 'function') return undefined

    let active = true
    const fetchUnread = () => {
      announcementApi
        .getUnreadCount()
        .then((res) => {
          if (active) {
            setUnreadAnnouncements(res?.data?.unreadCount ?? 0)
          }
        })
        .catch(() => {})
    }

    fetchUnread()
    window.addEventListener('announcements:updated', fetchUnread)
    return () => {
      active = false
      window.removeEventListener('announcements:updated', fetchUnread)
    }
  }, [userId])

  const handleConfirmMobileLogout = async () => {
    try {
      setLoggingOut(true)
      if (onItemClick) onItemClick()
      await logout()
      setIsLogoutModalOpen(false)
      navigate('/login', { replace: true })
    } finally {
      setLoggingOut(false)
    }
  }

  const isAdmin = role === 'admin'

  return (
    <aside
      className={`flex flex-col justify-between h-full ${
        isAdmin ? 'bg-slate-900 text-slate-200' : 'bg-white'
      } ${
        isMobile
          ? 'w-full p-4'
          : `w-64 border-r p-4 h-full overflow-y-auto ${
              isAdmin ? 'border-slate-800' : 'border-slate-200'
            }`
      }`}
      aria-label="Menu chức năng vai trò"
    >
      <div className="space-y-5">
        {/* Mobile User Profile Section inside Drawer */}
        {isMobile && user && (
          <div
            className={`p-3.5 border rounded-2xl flex items-center gap-3 ${
              isAdmin
                ? 'bg-slate-800/90 border-slate-700'
                : 'bg-gradient-to-r from-blue-50 to-indigo-50 border-blue-100'
            }`}
          >
            <div
              className={`w-10 h-10 rounded-full text-white flex items-center justify-center font-bold text-sm shadow-xs shrink-0 ${
                isAdmin
                  ? 'bg-gradient-to-tr from-indigo-500 to-slate-700'
                  : 'bg-gradient-to-tr from-blue-600 to-indigo-600'
              }`}
            >
              {user.fullName ? user.fullName.charAt(0).toUpperCase() : 'U'}
            </div>
            <div className="overflow-hidden">
              <p
                className={`text-xs font-bold truncate ${
                  isAdmin ? 'text-slate-100' : 'text-slate-800'
                }`}
              >
                {user.fullName || 'Người dùng'}
              </p>
              <span
                className={`inline-block text-[10px] font-semibold border px-2 py-0.2 rounded-full mt-0.5 ${
                  isAdmin
                    ? 'bg-indigo-500/20 text-indigo-200 border-indigo-400/40'
                    : badgeClass
                }`}
              >
                {roleLabel}
              </span>
            </div>
          </div>
        )}

        {/* Role Menu Header */}
        <div>
          <div className="flex items-center gap-2 px-3 mb-2.5">
            <Shield
              className={`w-3.5 h-3.5 shrink-0 ${
                isAdmin ? 'text-indigo-400' : 'text-blue-600'
              }`}
            />
            <p
              className={`text-[11px] font-bold uppercase tracking-wider truncate ${
                isAdmin ? 'text-slate-400' : 'text-slate-400'
              }`}
            >
              Danh mục {roleLabel}
            </p>
          </div>

          {/* Navigation Links */}
          <nav className="space-y-1.5" aria-label={`Menu ${roleLabel}`}>
            {items.map((item) => {
              const Icon = item.icon
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  onClick={() => onItemClick && onItemClick()}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                      isAdmin
                        ? isActive
                          ? 'bg-indigo-600/25 text-white font-semibold shadow-xs border-l-4 border-indigo-400'
                          : 'text-slate-300 hover:bg-slate-800 hover:text-white border-l-4 border-transparent'
                        : isActive
                          ? 'bg-blue-50 text-blue-700 font-semibold shadow-xs border-l-4 border-blue-600'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 border-l-4 border-transparent'
                    }`
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate flex-1">{item.label}</span>
                  {item.path.endsWith('/announcements') && unreadAnnouncements > 0 && (
                    <span
                      data-testid="sidebar-announcements-badge"
                      className="ml-auto inline-flex items-center justify-center min-w-5 h-5 px-1.5 text-[11px] font-bold rounded-full bg-rose-600 text-white shadow-xs"
                    >
                      {unreadAnnouncements > 99 ? '99+' : unreadAnnouncements}
                    </span>
                  )}
                </NavLink>
              )
            })}
          </nav>
        </div>
      </div>

      {/* Footer Info & Mobile Logout */}
      <div
        className={`space-y-3 pt-4 border-t mt-6 ${
          isAdmin ? 'border-slate-800' : 'border-slate-100'
        }`}
      >
        {isMobile && (
          <button
            type="button"
            onClick={() => setIsLogoutModalOpen(true)}
            className={`w-full flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-semibold rounded-xl transition-colors ${
              isAdmin
                ? 'text-rose-200 bg-rose-950/60 hover:bg-rose-900/70 border border-rose-800/60'
                : 'text-red-600 bg-red-50 hover:bg-red-100'
            }`}
          >
            <LogOut className="w-4 h-4" />
            <span>Đăng xuất tài khoản</span>
          </button>
        )}

        <div
          className={`p-3 rounded-xl border text-xs ${
            isAdmin
              ? 'bg-slate-800/80 border-slate-700/80 text-slate-200'
              : 'bg-slate-50 border-slate-100'
          }`}
        >
          <div
            className={`flex items-center gap-1.5 font-semibold ${
              isAdmin ? 'text-slate-100' : 'text-slate-700'
            }`}
          >
            <Sparkles
              className={`w-3.5 h-3.5 ${
                isAdmin ? 'text-indigo-400' : 'text-blue-600'
              }`}
            />
            <span>Hệ thống EduLMS</span>
          </div>
          <p
            className={`text-[11px] mt-0.5 ${
              isAdmin ? 'text-slate-400' : 'text-slate-400'
            }`}
          >
            {isAdmin ? 'Không gian Quản trị viên' : 'Phiên bản v1.0.0 Stable'}
          </p>
        </div>
      </div>

      <LogoutConfirmModal
        open={isLogoutModalOpen}
        loading={loggingOut}
        userName={user?.fullName || ''}
        onCancel={() => setIsLogoutModalOpen(false)}
        onConfirm={handleConfirmMobileLogout}
      />
    </aside>
  )
}

export default Sidebar
