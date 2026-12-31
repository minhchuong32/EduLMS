import { Routes, Route, Navigate } from 'react-router-dom'
import MainLayout from '@/layouts/MainLayout'
import AuthLayout from '@/layouts/AuthLayout'
import DashboardLayout from '@/layouts/DashboardLayout'
import PrivateRoute from './PrivateRoute'
import RoleRoute from './RoleRoute'

// Feature Pages
import LoginPage from '@/features/auth/LoginPage'
import ActivatePage from '@/features/auth/ActivatePage'
import AdminDashboard from '@/features/admin/AdminDashboard'
import ImportUsersPage from '@/features/admin/ImportUsersPage'
import UsersManagementPage from '@/features/admin/UsersManagementPage'
import AdminReportsPage from '@/features/admin/AdminReportsPage'
import AdminGradebookPage from '@/features/admin/AdminGradebookPage'
import AcademicStructurePage from '@/features/admin/AcademicStructurePage'
import ClassStudentsPage from '@/features/admin/ClassStudentsPage'
import ClassPlacementPage from '@/features/admin/ClassPlacementPage'
import GradeLockSettingsPage from '@/features/admin/GradeLockSettingsPage'
import ExamReviewSettingsPage from '@/features/admin/ExamReviewSettingsPage'
import ExamAttemptGradingPage from '@/features/teacher/ExamAttemptGradingPage'
import TeacherDashboard from '@/features/teacher/TeacherDashboard'
import TeacherClassesPage from '@/features/teacher/TeacherClassesPage'
import TeacherLessonListPage from '@/features/teacher/TeacherLessonListPage'
import TeacherAssignmentPage from '@/features/teacher/TeacherAssignmentPage'
import TeacherQuestionExamPage from '@/features/teacher/TeacherQuestionExamPage'
import TeacherGradebookPage from '@/features/teacher/TeacherGradebookPage'
import StudentDashboard from '@/features/student/StudentDashboard'
import StudentLessonViewerPage from '@/features/student/StudentLessonViewerPage'
import StudentAssignmentPage from '@/features/student/StudentAssignmentPage'
import StudentExamListPage from '@/features/student/StudentExamListPage'
import StudentGradeLookupPage from '@/features/student/StudentGradeLookupPage'
import ExamTakingPage from '@/features/student/exam/ExamTakingPage'
import ExamResultReviewPage from '@/features/student/exam/ExamResultReviewPage'
import ParentDashboard from '@/features/parent/ParentDashboard'
import WeeklyTimetablePage from '@/features/timetable/WeeklyTimetablePage'
import AnnouncementsPage from '@/features/announcements/AnnouncementsPage'
import HomePage from '@/features/portal/HomePage'
import NewsPage from '@/features/portal/NewsPage'
import NewsDetailPage from '@/features/portal/NewsDetailPage'
import GuidePage from '@/features/portal/GuidePage'
import PrivacyPolicyPage from '@/features/portal/PrivacyPolicyPage'
import TermsOfUsePage from '@/features/portal/TermsOfUsePage'
import NotFoundPage from '@/features/portal/NotFoundPage'
import UnauthorizedPage from '@/features/portal/UnauthorizedPage'

export const AppRoutes = () => {
  return (
    <Routes>
      {/* Public Portal Routes */}
      <Route element={<MainLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/tin-giao-duc" element={<NewsPage />} />
        <Route path="/tin-giao-duc/:slug" element={<NewsDetailPage />} />
        <Route path="/huong-dan" element={<GuidePage />} />
        <Route path="/chinh-sach-bao-mat" element={<PrivacyPolicyPage />} />
        <Route path="/dieu-khoan-su-dung" element={<TermsOfUsePage />} />
        <Route path="/portal/news" element={<Navigate to="/tin-giao-duc" replace />} />
        <Route path="/portal/guides" element={<Navigate to="/huong-dan" replace />} />
        <Route path="/unauthorized" element={<UnauthorizedPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>

      {/* Auth Routes */}
      <Route element={<AuthLayout />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/activate" element={<ActivatePage />} />
        <Route path="/register" element={<Navigate to="/activate" replace />} />
      </Route>

      {/* Authenticated Routes Protected by PrivateRoute */}
      <Route element={<PrivateRoute />}>
        {/* Admin Protected Dashboard */}
        <Route element={<RoleRoute allowedRoles={['admin']} />}>
          <Route element={<DashboardLayout />}>
            <Route path="/admin/dashboard" element={<AdminDashboard />} />
            <Route path="/admin/academic-structure" element={<AcademicStructurePage />} />
            <Route path="/admin/class-students" element={<ClassStudentsPage />} />
            <Route path="/admin/class-placements" element={<ClassPlacementPage />} />
            <Route path="/admin/classes/:classId/students" element={<ClassStudentsPage />} />
            <Route path="/admin/timetable" element={<WeeklyTimetablePage />} />
            <Route path="/admin/users" element={<UsersManagementPage />} />
            <Route path="/admin/import-users" element={<ImportUsersPage />} />
            <Route path="/admin/reports" element={<AdminReportsPage />} />
            <Route path="/admin/gradebook" element={<AdminGradebookPage />} />
            <Route path="/admin/announcements" element={<AnnouncementsPage />} />
            <Route path="/admin/grade-locks" element={<GradeLockSettingsPage />} />
            <Route path="/admin/exam-review" element={<ExamReviewSettingsPage />} />
            <Route path="/admin/exams/:examId/grade/:attemptId" element={<ExamAttemptGradingPage />} />
          </Route>
        </Route>

        {/* Teacher Protected Dashboard */}
        <Route element={<RoleRoute allowedRoles={['teacher']} />}>
          <Route element={<DashboardLayout />}>
            <Route path="/teacher/dashboard" element={<TeacherDashboard />} />
            <Route path="/teacher/classes" element={<TeacherClassesPage />} />
            <Route path="/teacher/timetable" element={<WeeklyTimetablePage />} />
            <Route path="/teacher/lessons" element={<TeacherLessonListPage />} />
            <Route path="/teacher/assignments" element={<TeacherAssignmentPage />} />
            <Route path="/teacher/questions" element={<TeacherQuestionExamPage />} />
            <Route path="/teacher/exams" element={<TeacherQuestionExamPage />} />
            <Route path="/teacher/exams/:examId/grade/:attemptId" element={<ExamAttemptGradingPage />} />
            <Route path="/teacher/gradebook" element={<TeacherGradebookPage />} />
            <Route path="/teacher/announcements" element={<AnnouncementsPage />} />
          </Route>
        </Route>

        {/* Student Protected Dashboard */}
        <Route element={<RoleRoute allowedRoles={['student']} />}>
          <Route element={<DashboardLayout />}>
            <Route path="/student/dashboard" element={<StudentDashboard />} />
            <Route path="/student/timetable" element={<WeeklyTimetablePage />} />
            <Route path="/student/lessons" element={<StudentLessonViewerPage />} />
            <Route path="/student/assignments" element={<StudentAssignmentPage />} />
            <Route path="/student/exams" element={<StudentExamListPage />} />
            <Route path="/student/exams/:examId/take" element={<ExamTakingPage />} />
            <Route path="/student/exams/:examId/result" element={<ExamResultReviewPage />} />
            <Route path="/student/grades" element={<StudentGradeLookupPage />} />
            <Route path="/student/announcements" element={<AnnouncementsPage />} />
          </Route>
        </Route>

        {/* Parent Protected Dashboard */}
        <Route element={<RoleRoute allowedRoles={['parent']} />}>
          <Route element={<DashboardLayout />}>
            <Route path="/parent/dashboard" element={<ParentDashboard />} />
            <Route path="/parent/grades" element={<StudentGradeLookupPage />} />
            <Route path="/parent/announcements" element={<AnnouncementsPage />} />
          </Route>
        </Route>
      </Route>
    </Routes>
  )
}

export const AppRouter = AppRoutes
export default AppRoutes
