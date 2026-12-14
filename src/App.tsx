import { lazy, Suspense, useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { AppShell } from '@/layouts/AppShell'
import { PublicLayout } from '@/layouts/PublicLayout'
import { PageSkeleton } from '@/components/ui'
import NotFound from '@/pages/public/NotFound'
import Intro from '@/pages/public/Intro'

const p = <T,>(f: () => Promise<{ default: T }>) => lazy(f as never)

// Public & auth
const Legal = p(() => import('@/pages/public/Legal'))
const Login = p(() => import('@/pages/auth/Login'))
const Register = p(() => import('@/pages/auth/Register'))
const ForgotPassword = p(() => import('@/pages/auth/ForgotPassword'))
const ResetPassword = p(() => import('@/pages/auth/ResetPassword'))
// Reader
const ReaderHome = p(() => import('@/pages/reader/Dashboard'))
const Library = p(() => import('@/pages/reader/Library'))
const CategoryPage = p(() => import('@/pages/reader/Category'))
const BookPage = p(() => import('@/pages/reader/Book'))
const Passport = p(() => import('@/pages/reader/Passport'))
const SubmissionEditor = p(() => import('@/pages/reader/SubmissionEditor'))
const SubmissionView = p(() => import('@/pages/reader/SubmissionView'))
const Certificate = p(() => import('@/pages/reader/Certificate'))
const Assessment = p(() => import('@/pages/reader/Assessment'))
const Profile = p(() => import('@/pages/reader/Profile'))
const Notifications = p(() => import('@/pages/shared/Notifications'))
// Judge
const JudgeHome = p(() => import('@/pages/judge/Assignments'))
const JudgeReview = p(() => import('@/pages/judge/Review'))
// Admin
const AdminOverview = p(() => import('@/pages/admin/Overview'))
const AdminSubmissions = p(() => import('@/pages/admin/Submissions'))
const AdminReaders = p(() => import('@/pages/admin/Readers'))
const AdminReader = p(() => import('@/pages/admin/ReaderDetail'))
const AdminLibrary = p(() => import('@/pages/admin/LibraryAdmin'))
const AdminBook = p(() => import('@/pages/admin/BookAdmin'))
const AdminJudges = p(() => import('@/pages/admin/Judges'))
const AdminReports = p(() => import('@/pages/admin/Reports'))
const AdminSettings = p(() => import('@/pages/admin/SettingsAdmin'))
const AdminActivity = p(() => import('@/pages/admin/Activity'))
const AdminAccess = p(() => import('@/pages/admin/Access'))

function ScrollTop() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return null
}

export function App() {
  return (
    <>
      <ScrollTop />
      <Suspense fallback={<div className="mx-auto max-w-5xl p-8"><PageSkeleton /></div>}>
        <Routes>
          {/* A short intro, then straight to the service. */}
          <Route index element={<Intro />} />
          <Route element={<PublicLayout />}>
            <Route path="privacy" element={<Legal kind="privacy" />} />
            <Route path="terms" element={<Legal kind="terms" />} />
            <Route path="login" element={<Login />} />
            <Route path="register" element={<Register />} />
            <Route path="forgot-password" element={<ForgotPassword />} />
            <Route path="reset-password" element={<ResetPassword />} />
          </Route>

          <Route path="app" element={<AppShell portal="reader" roles={['reader']} />}>
            <Route index element={<ReaderHome />} />
            <Route path="library" element={<Library />} />
            <Route path="library/:slug" element={<CategoryPage />} />
            <Route path="books/:id" element={<BookPage />} />
            <Route path="passport" element={<Passport />} />
            <Route path="passport/new" element={<SubmissionEditor />} />
            <Route path="passport/:id" element={<SubmissionView />} />
            <Route path="passport/:id/certificate" element={<Certificate />} />
            <Route path="passport/:id/edit" element={<SubmissionEditor />} />
            <Route path="assessment/:submissionId" element={<Assessment />} />
            <Route path="profile" element={<Profile />} />
            <Route path="notifications" element={<Notifications />} />
          </Route>

          <Route path="judge" element={<AppShell portal="judge" roles={['judge']} />}>
            <Route index element={<JudgeHome mode="open" />} />
            <Route path="history" element={<JudgeHome mode="history" />} />
            <Route path="review/:assignmentId" element={<JudgeReview />} />
            <Route path="notifications" element={<Notifications />} />
          </Route>

          <Route path="admin" element={<AppShell portal="admin" roles={['admin', 'super_admin']} />}>
            <Route index element={<AdminOverview />} />
            <Route path="submissions" element={<AdminSubmissions />} />
            <Route path="readers" element={<AdminReaders />} />
            <Route path="readers/:id" element={<AdminReader />} />
            <Route path="library" element={<AdminLibrary />} />
            <Route path="books/:id" element={<AdminBook />} />
            <Route path="judges" element={<AdminJudges />} />
            <Route path="reports" element={<AdminReports />} />
            <Route path="settings" element={<AdminSettings />} />
            <Route path="activity" element={<AdminActivity />} />
            <Route path="access" element={<AdminAccess />} />
          </Route>

          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </>
  )
}
