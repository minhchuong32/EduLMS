import { Outlet } from 'react-router-dom'
import Header from '@/components/common/Header'
import Footer from '@/components/common/Footer'

export const MainLayout = () => {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 overflow-x-clip">
      <Header />
      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 min-w-0 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8 focus:outline-hidden"
      >
        <Outlet />
      </main>
      <Footer />
    </div>
  )
}

export const PublicLayout = MainLayout
export default MainLayout
