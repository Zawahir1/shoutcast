import { DashboardSidebar } from '@/components/dashboard-sidebar'
import { Navbar } from '@/components/navbar'

export default function AppLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <>
      <Navbar />
      <div className="flex">
        <DashboardSidebar />
        <main className="flex-1 bg-background">{children}</main>
      </div>
    </>
  )
}
