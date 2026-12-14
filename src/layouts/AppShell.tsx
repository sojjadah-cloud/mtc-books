import { useEffect, useState, type ComponentType } from 'react'
import { CommandPalette } from '@/components/CommandPalette'
import { TEXT_SIZES, applyTextSize, getTextSize, type TextSize } from '@/lib/textSize'
import { NavLink, Outlet, useLocation, Navigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  Bell, BookMarked, ChevronsLeft, ChevronsRight, ClipboardCheck, FileBarChart, Gavel, History,
  LayoutDashboard, Library, LogOut, Menu, ScrollText, Search, Settings, ShieldCheck, Type, UserRound, Users, X, Inbox,
} from 'lucide-react'
import { Logo, Mark } from '@/components/Logo'
import { DemoBar } from '@/components/ConfigNotice'
import { cx, PageSkeleton } from '@/components/ui'
import { useAuth } from '@/lib/auth'
import { supabase } from '@/lib/supabase'
import { ROLE_LABEL } from '@/lib/status'
import type { AppRole } from '@/lib/types'

type Icon = ComponentType<{ className?: string }>
interface NavItem { to: string; label: string; icon: Icon; end?: boolean; roles?: AppRole[] }
interface NavGroup { label?: string; items: NavItem[] }

const NAV: Record<'reader' | 'admin' | 'judge', NavGroup[]> = {
  reader: [
    { items: [
      { to: '/app', label: 'الرئيسية', icon: LayoutDashboard, end: true },
      { to: '/app/library', label: 'المكتبة', icon: Library },
      { to: '/app/passport', label: 'جواز القراءة', icon: BookMarked },
    ] },
    { label: 'الحساب', items: [
      { to: '/app/notifications', label: 'الإشعارات', icon: Bell },
      { to: '/app/profile', label: 'الملف الشخصي', icon: UserRound },
    ] },
  ],
  judge: [
    { items: [
      { to: '/judge', label: 'السجلات المسندة', icon: Inbox, end: true },
      { to: '/judge/history', label: 'التقييمات السابقة', icon: History },
      { to: '/judge/notifications', label: 'الإشعارات', icon: Bell },
    ] },
  ],
  admin: [
    { items: [
      { to: '/admin', label: 'نظرة عامة', icon: LayoutDashboard, end: true },
      { to: '/admin/submissions', label: 'السجلات والتحكيم', icon: ClipboardCheck },
      { to: '/admin/readers', label: 'القرّاء', icon: Users },
      { to: '/admin/library', label: 'المكتبة والأسئلة', icon: Library },
      { to: '/admin/judges', label: 'المحكّمون', icon: Gavel },
      { to: '/admin/reports', label: 'التقارير', icon: FileBarChart },
    ] },
    { label: 'النظام', items: [
      { to: '/admin/settings', label: 'الإعدادات', icon: Settings },
      { to: '/admin/activity', label: 'سجل النشاط', icon: ScrollText },
      { to: '/admin/access', label: 'الصلاحيات', icon: ShieldCheck, roles: ['super_admin'] },
    ] },
  ],
}

/** Phone tab bar for readers: the four places they use most, one tap away. */
const READER_TABS: NavItem[] = [
  { to: '/app', label: 'الرئيسية', icon: LayoutDashboard, end: true },
  { to: '/app/library', label: 'المكتبة', icon: Library },
  { to: '/app/passport', label: 'الجواز', icon: BookMarked },
  { to: '/app/notifications', label: 'الإشعارات', icon: Bell },
  { to: '/app/profile', label: 'حسابي', icon: UserRound },
]

const PORTAL_LABEL = { reader: 'بوابة القارئ', judge: 'بوابة التحكيم', admin: 'بوابة الإدارة' }

export function AppShell({ portal, roles }: { portal: 'reader' | 'admin' | 'judge'; roles: AppRole[] }) {
  const auth = useAuth()
  const location = useLocation()
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('btb:nav') === '1')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [textSize, setTextSize] = useState<TextSize>(getTextSize)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPaletteOpen((o) => !o) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => { setMobileOpen(false) }, [location.pathname])
  useEffect(() => { localStorage.setItem('btb:nav', collapsed ? '1' : '0') }, [collapsed])

  const unread = useQuery({
    queryKey: ['notifications', 'unread', auth.session?.user.id],
    enabled: !!auth.session,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { count } = await supabase.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null)
      return count ?? 0
    },
  })

  if (auth.loading) return <div className="mx-auto max-w-5xl p-8"><PageSkeleton /></div>
  if (!auth.session) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />
  if (!auth.hasRole(...roles)) return <Navigate to={auth.home} replace />

  const groups = NAV[portal].map((g) => ({ ...g, items: g.items.filter((i) => !i.roles || auth.hasRole(...i.roles)) }))
  const notifPath = portal === 'admin' ? null : portal === 'judge' ? '/judge/notifications' : '/app/notifications'
  const primaryRole = auth.roles.includes('super_admin') ? 'super_admin' : auth.roles.includes('admin') ? 'admin'
    : auth.roles.includes('judge') ? 'judge' : 'reader'
  // Users with several roles can switch portals.
  const portals = [
    auth.hasRole('reader') && portal !== 'reader' && { to: '/app', label: 'بوابة القارئ' },
    auth.hasRole('judge') && portal !== 'judge' && { to: '/judge', label: 'بوابة التحكيم' },
    auth.hasRole('admin', 'super_admin') && portal !== 'admin' && { to: '/admin', label: 'بوابة الإدارة' },
  ].filter(Boolean) as { to: string; label: string }[]

  const nav = (isCollapsed: boolean) => (
    <nav className="flex flex-1 flex-col gap-6 overflow-y-auto px-3 py-4" aria-label={PORTAL_LABEL[portal]}>
      {groups.map((g, i) => (
        <div key={i}>
          {g.label && !isCollapsed && <p className="mb-2 px-3 text-xs font-medium text-subtle">{g.label}</p>}
          <ul className="space-y-0.5">
            {g.items.map((item) => (
              <li key={item.to}>
                <NavLink to={item.to} end={item.end} title={isCollapsed ? item.label : undefined}
                  className={({ isActive }) => cx(
                    'group relative flex h-10 items-center gap-3 rounded-md px-3 text-sm transition-colors duration-150',
                    isActive ? 'bg-brand-50 text-ink font-medium' : 'text-muted hover:bg-mist hover:text-ink',
                    isCollapsed && 'justify-center px-0',
                  )}>
                  {({ isActive }) => (
                    <>
                      {isActive && <span className="absolute inset-y-2 start-0 w-0.5 rounded-full bg-brand" aria-hidden />}
                      <item.icon className={cx('size-[18px] shrink-0', isActive ? 'text-brand-ink' : '')} />
                      {!isCollapsed && <span className="truncate">{item.label}</span>}
                      {!isCollapsed && item.icon === Bell && (unread.data ?? 0) > 0 && (
                        <span className="num ms-auto rounded-sm bg-brand px-1.5 text-xs font-semibold text-white">{unread.data}</span>
                      )}
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {portals.length > 0 && !isCollapsed && (
        <div className="mt-auto border-t border-line pt-4">
          <p className="mb-2 px-3 text-xs font-medium text-subtle">التنقل بين البوابات</p>
          {portals.map((p) => (
            <NavLink key={p.to} to={p.to} className="flex h-9 items-center rounded-md px-3 text-sm text-muted hover:bg-mist hover:text-ink">
              {p.label}
            </NavLink>
          ))}
        </div>
      )}
    </nav>
  )

  const searchButton = (isCollapsed: boolean) => (
    <button onClick={() => setPaletteOpen(true)} title="بحث سريع (Ctrl+K)"
      className={cx('press mx-3 mt-4 flex h-10 items-center gap-2 rounded-md bg-mist px-3 text-sm text-muted ring-1 ring-inset ring-line hover:text-ink',
        isCollapsed && 'justify-center px-0')}>
      <Search className="size-4 shrink-0" aria-hidden />
      {!isCollapsed && <><span className="flex-1 text-start">بحث سريع</span><kbd className="latin text-xs text-subtle">Ctrl K</kbd></>}
      {isCollapsed && <span className="sr-only">بحث سريع</span>}
    </button>
  )

  const textSizeControl = (
    <div className="mb-3 px-2">
      <p className="mb-2 flex items-center gap-2 text-xs text-subtle"><Type className="size-3.5" aria-hidden />حجم الخط</p>
      <div className="grid grid-cols-4 gap-1" role="radiogroup" aria-label="حجم الخط">
        {TEXT_SIZES.map((s, i) => (
          <button key={s.key} role="radio" aria-checked={textSize === s.key} title={s.label}
            onClick={() => { setTextSize(s.key); applyTextSize(s.key) }}
            className={cx('press h-8 rounded-md font-bold ring-1 ring-inset', textSize === s.key ? 'bg-brand-50 text-brand-ink ring-brand/40' : 'text-muted ring-line hover:bg-mist')}
            style={{ fontSize: `${12 + i * 2}px` }}>
            أ<span className="sr-only">{s.label}</span>
          </button>
        ))}
      </div>
    </div>
  )

  const userBlock = (isCollapsed: boolean) => (
    <div className={cx('border-t border-line p-3', isCollapsed && 'flex flex-col items-center gap-2')}>
      {!isCollapsed && textSizeControl}
      {!isCollapsed && (
        <div className="mb-2 px-2">
          <p className="truncate text-sm font-medium text-ink">{auth.profile?.full_name}</p>
          <p className="text-xs text-subtle">{ROLE_LABEL[primaryRole]}</p>
        </div>
      )}
      <button onClick={() => auth.signOut()} title="تسجيل الخروج"
        className={cx('flex h-9 items-center gap-3 rounded-md px-3 text-sm text-muted hover:bg-mist hover:text-ink',
          isCollapsed ? 'justify-center px-0 w-10' : 'w-full')}>
        <LogOut className="size-4" />{!isCollapsed && 'تسجيل الخروج'}
      </button>
    </div>
  )

  return (
    <div className="min-h-dvh lg:flex">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-[70] focus:rounded-md focus:bg-white focus:px-4 focus:py-2">
        تخطَّ إلى المحتوى
      </a>

      {/* Desktop sidebar */}
      <aside className={cx('no-print sticky top-0 hidden h-dvh shrink-0 flex-col border-e border-line bg-white transition-[width] duration-200 lg:flex',
        collapsed ? 'w-[72px]' : 'w-64')}>
        <div className={cx('flex h-16 items-center border-b border-line', collapsed ? 'justify-center' : 'justify-between px-5')}>
          {collapsed ? <Mark /> : <Logo to={auth.home} />}
        </div>
        {searchButton(collapsed)}
        {!collapsed && <p className="px-6 pt-4 text-xs font-medium text-brand-ink">{PORTAL_LABEL[portal]}</p>}
        {nav(collapsed)}
        <button onClick={() => setCollapsed((c) => !c)} aria-label={collapsed ? 'توسيع القائمة' : 'طي القائمة'}
          className="mx-3 mb-1 flex h-8 items-center justify-center rounded-md text-subtle hover:bg-mist hover:text-ink">
          {collapsed ? <ChevronsLeft className="size-4" /> : <ChevronsRight className="size-4" />}
        </button>
        {userBlock(collapsed)}
      </aside>

      {/* Mobile top bar */}
      <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-white/95 px-4 backdrop-blur lg:hidden">
        <button onClick={() => setMobileOpen(true)} className="-ms-2 rounded-md p-2 text-ink" aria-label="فتح القائمة" aria-expanded={mobileOpen}>
          <Menu className="size-5" />
        </button>
        <Logo to={auth.home} />
        {notifPath ? (
          <NavLink to={notifPath} className="relative -me-2 rounded-md p-2 text-ink" aria-label="الإشعارات">
            <Bell className="size-5" />
            {(unread.data ?? 0) > 0 && <span className="absolute end-1.5 top-1.5 size-2 rounded-full bg-brand" />}
          </NavLink>
        ) : <span className="w-9" />}
      </header>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 animate-fade-in bg-navy-deep/50" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 start-0 flex w-[84%] max-w-xs animate-drawer-in flex-col bg-white">
            <div className="flex h-14 items-center justify-between border-b border-line px-4">
              <Logo to={auth.home} />
              <button onClick={() => setMobileOpen(false)} className="rounded-md p-2 text-muted" aria-label="إغلاق القائمة">
                <X className="size-5" />
              </button>
            </div>
            {searchButton(false)}
            {nav(false)}
            {userBlock(false)}
          </aside>
        </div>
      )}

      <main id="main" className="min-w-0 flex-1">
        <DemoBar />
        <div key={location.pathname} className={cx('mx-auto w-full max-w-6xl animate-page-in px-4 py-6 sm:px-6 sm:py-8 lg:px-10 lg:py-10',
          portal === 'reader' && 'pb-28 sm:pb-28 lg:pb-10')}>
          <Outlet />
        </div>
      </main>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} staff={portal === 'admin'}
        pages={groups.flatMap((g) => g.items).map(({ to, label, icon }) => ({ to, label, icon }))} />

      {portal === 'reader' && (
        <nav aria-label="التنقل السريع"
          className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
          <ul className="mx-auto grid max-w-md grid-cols-5">
            {READER_TABS.map((t) => (
              <li key={t.to}>
                <NavLink to={t.to} end={t.end}
                  className={({ isActive }) => cx('press relative flex h-16 flex-col items-center justify-center gap-1 text-xs',
                    isActive ? 'font-bold text-ink' : 'text-muted')}>
                  {({ isActive }) => (
                    <>
                      {isActive && <span className="absolute inset-x-5 top-0 h-0.5 rounded-full bg-brand" aria-hidden />}
                      <span className="relative">
                        <t.icon className={cx('size-5', isActive && 'text-brand-ink')} />
                        {t.icon === Bell && (unread.data ?? 0) > 0 && (
                          <span className="absolute -end-1.5 -top-1 size-2 rounded-full bg-brand ring-2 ring-white" aria-label="إشعارات غير مقروءة" />
                        )}
                      </span>
                      {t.label}
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  )
}
