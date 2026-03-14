import Sidebar from './Sidebar'
import Topbar from './Topbar'

export default function DashboardLayout({ title, menuItems = [], children }) {
  return (
    <div className="min-h-screen bg-brand-bg text-brand-text">
      <div className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(circle_at_20%_0%,rgba(99,102,241,0.18),transparent_42%),radial-gradient(circle_at_80%_80%,rgba(14,165,233,0.1),transparent_40%)]" />
      <Topbar title={title} />
      <div className="mx-auto flex w-full max-w-[1680px]">
        <Sidebar items={menuItems} />
        <main className="w-full p-4 md:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  )
}
