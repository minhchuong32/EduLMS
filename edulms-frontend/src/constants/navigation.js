import {
  LayoutDashboard,
  Users,
  FileSpreadsheet,
  BarChart3,
  Building2,
  BookOpen,
  GraduationCap,
  ClipboardList,
  Calendar,
  Award,
  HelpCircle,
  FileText,
  Layers,
  Megaphone,
} from 'lucide-react'
import { ROLES } from './roles'

/**
 * Cấu hình danh mục menu tập trung theo từng vai trò (Role-Based Menu)
 * Quản trị viên, Giáo viên, Học sinh, Phụ huynh
 */
export const ROLE_NAVIGATION_MENU = {
  [ROLES.ADMIN]: [
    {
      label: 'Tổng quan hệ thống',
      path: '/admin/dashboard',
      icon: LayoutDashboard,
    },
    {
      label: 'Cơ cấu học vụ',
      path: '/admin/academic-structure',
      icon: Building2,
    },
    {
      label: 'Xếp lớp học sinh',
      path: '/admin/class-students',
      icon: GraduationCap,
    },
    {
      label: 'Đợt xếp lớp',
      path: '/admin/class-placements',
      icon: Layers,
    },
    {
      label: 'Thời khóa biểu',
      path: '/admin/timetable',
      icon: Calendar,
    },
    {
      label: 'Quản lý người dùng',
      path: '/admin/users',
      icon: Users,
    },
    {
      label: 'Import tài khoản',
      path: '/admin/import-users',
      icon: FileSpreadsheet,
    },
    {
      label: 'Báo cáo',
      path: '/admin/reports',
      icon: BarChart3,
    },
    {
      label: 'Sổ điểm năm học',
      path: '/admin/gradebook',
      icon: ClipboardList,
    },
    {
      label: 'Thông báo',
      path: '/admin/announcements',
      icon: Megaphone,
    },
    {
      label: 'Khóa nhập điểm',
      path: '/admin/grade-locks',
      icon: BarChart3,
    },
    {
      label: 'Chấm thi và phúc khảo',
      path: '/admin/exam-review',
      icon: ClipboardList,
    },
  ],
  [ROLES.TEACHER]: [
    {
      label: 'Trang tổng quan',
      path: '/teacher/dashboard',
      icon: LayoutDashboard,
    },
    {
      label: 'Lịch giảng dạy',
      path: '/teacher/timetable',
      icon: Calendar,
    },
    {
      label: 'Quản lý bài giảng',
      path: '/teacher/lessons',
      icon: BookOpen,
    },
    {
      label: 'Lớp của tôi',
      path: '/teacher/classes',
      icon: Users,
    },
    {
      label: 'Bài tập',
      path: '/teacher/assignments',
      icon: GraduationCap,
    },
    {
      label: 'Ngân hàng câu hỏi & Đề thi',
      path: '/teacher/questions',
      icon: HelpCircle,
    },
    {
      label: 'Sổ điểm',
      path: '/teacher/gradebook',
      icon: ClipboardList,
    },
    {
      label: 'Thông báo',
      path: '/teacher/announcements',
      icon: Megaphone,
    },
  ],
  [ROLES.STUDENT]: [
    {
      label: 'Góc học tập',
      path: '/student/dashboard',
      icon: LayoutDashboard,
    },
    {
      label: 'Thời khóa biểu',
      path: '/student/timetable',
      icon: Calendar,
    },
    {
      label: 'Bài học',
      path: '/student/lessons',
      icon: BookOpen,
    },
    {
      label: 'Bài tập',
      path: '/student/assignments',
      icon: ClipboardList,
    },
    {
      label: 'Đề kiểm tra',
      path: '/student/exams',
      icon: FileText,
    },
    {
      label: 'Điểm',
      path: '/student/grades',
      icon: Award,
    },
    {
      label: 'Thông báo',
      path: '/student/announcements',
      icon: Megaphone,
    },
  ],
  [ROLES.PARENT]: [
    {
      label: 'Tổng quan con em',
      path: '/parent/dashboard',
      icon: LayoutDashboard,
    },
    {
      label: 'Điểm số của con',
      path: '/parent/grades',
      icon: Award,
    },
    {
      label: 'Thông báo',
      path: '/parent/announcements',
      icon: Megaphone,
    },
  ],
}

/**
 * Lấy danh sách menu điều hướng theo vai trò người dùng
 * @param {string} role - Vai trò của người dùng ('admin', 'teacher', 'student', 'parent')
 * @returns {Array} Danh sách menu items
 */
export const getNavigationByRole = (role) => {
  return ROLE_NAVIGATION_MENU[role] || ROLE_NAVIGATION_MENU[ROLES.STUDENT] || []
}

export default ROLE_NAVIGATION_MENU

