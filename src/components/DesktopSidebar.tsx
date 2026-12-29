import {
  Activity,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  CloudSun,
  ClipboardList,
  History,
  Home,
  Landmark,
  Leaf,
  Mic,
  MoreHorizontal,
  Settings,
  ShieldAlert,
  ShoppingBasket,
  Sprout,
  UserRound,
} from 'lucide-react';
import { NavLink, useLocation } from 'react-router-dom';
import { useApp } from '@/context/AppContext';

type DesktopSidebarProps = {
  collapsed: boolean;
  onToggle: () => void;
};

type NavItem = {
  to: string;
  label: string;
  icon: typeof Home;
  featured?: boolean;
  end?: boolean;
};

const moreRoutes = [
  '/more',
  '/profit',
  '/schemes',
  '/support',
  '/soil',
  '/settings',
  '/farm-tasks',
  '/history',
  '/notifications',
  '/profile',
  '/crop-recommendation',
  '/sell-crop',
  '/crop-health',
  '/crop-monitoring',
  '/safety',
];

function SidebarLink({
  item,
  collapsed,
}: {
  item: NavItem;
  collapsed: boolean;
}) {
  const { pathname } = useLocation();
  const active = item.to === '/more'
    ? moreRoutes.includes(pathname)
    : item.end
      ? pathname === item.to
      : pathname === item.to || pathname.startsWith(item.to + '/');

  return (
    <NavLink
      to={item.to}
      end={item.end}
      title={collapsed ? item.label : undefined}
      aria-label={item.label}
      aria-current={active ? 'page' : undefined}
      className={({ isActive }) => {
        const selected = item.to === '/more' ? active : isActive;
        if (item.featured) {
          return `group flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-300 ${
            selected
              ? 'bg-lime-300 text-emerald-950 shadow-lg shadow-black/15'
              : 'bg-white/10 text-lime-100 hover:bg-white/20'
          }`;
        }
        return `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-300 ${
          selected
            ? 'bg-white/15 text-lime-200'
            : 'text-slate-200/80 hover:bg-white/10 hover:text-white'
        }`;
      }}
    >
      <item.icon
        className={`h-[19px] w-[19px] shrink-0 ${item.featured ? 'stroke-[2.4]' : ''}`}
        aria-hidden="true"
      />
      {!collapsed && <span className="truncate">{item.label}</span>}
      {!collapsed && item.featured && <span className="ml-auto h-2 w-2 rounded-full bg-emerald-500" />}
    </NavLink>
  );
}

export function DesktopSidebar({ collapsed, onToggle }: DesktopSidebarProps) {
  const { t } = useApp();
  const location = useLocation();
  const hiddenRoutes = ['/', '/auth', '/onboarding', '/farmer-details'];
  if (
    hiddenRoutes.includes(location.pathname) ||
    location.pathname.startsWith('/dev/')
  ) {
    return null;
  }

  const primaryItems: NavItem[] = [
    { to: '/dashboard', icon: Home, label: t('home'), end: true },
    { to: '/talk', icon: Mic, label: t('talkToAI'), featured: true },
  ];

  const farmItems: NavItem[] = [
    { to: '/crop-health', icon: Leaf, label: t('cropHealth') },
    { to: '/crop-monitoring', icon: Activity, label: 'Crop Monitoring' },
    { to: '/crop-recommendation', icon: Sprout, label: 'Crop Guidance' },
    { to: '/farm-tasks', icon: ClipboardList, label: 'Farm Tasks' },
    { to: '/sell-crop', icon: ShoppingBasket, label: t('sellCrop') },
  ];

  const insightItems: NavItem[] = [
    { to: '/weather', icon: CloudSun, label: t('weather') },
    { to: '/market', icon: BarChart3, label: t('marketPrice') },
    { to: '/safety', icon: ShieldAlert, label: t('safety') },
  ];

  const utilityItems: NavItem[] = [
    { to: '/history', icon: History, label: 'Analysis History' },
    { to: '/more', icon: MoreHorizontal, label: t('more') },
  ];

  const SectionLabel = ({ children }: { children: string }) => (
    collapsed ? null : (
      <p className="px-3 pb-1 pt-4 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400/65">
        {children}
      </p>
    )
  );

  return (
    <aside
      className={`fixed inset-y-0 left-0 z-[60] hidden flex-col border-r border-white/10 bg-[#102b20] text-white shadow-2xl transition-[width] duration-200 md:flex ${
        collapsed ? 'w-[76px]' : 'w-64'
      }`}
      aria-label="Main navigation"
    >
      <div className={`flex h-[76px] shrink-0 items-center border-b border-white/10 ${collapsed ? 'justify-center px-2' : 'gap-3 px-5'}`}>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-green-500 to-teal-600 shadow-lg shadow-green-950/30">
          <Sprout className="h-6 w-6 text-white" />
        </span>
        {!collapsed && (
          <div className="min-w-0">
            <p className="font-display text-base font-bold tracking-tight">SmartFarm <span className="text-lime-300">AI</span></p>
            <p className="text-[10px] text-emerald-100/60">Intelligent Farming Assistant</p>
          </div>
        )}
      </div>

      <nav className="min-h-0 flex-1 overflow-y-auto px-3 pb-4 pt-3" aria-label="Application sections">
        <SectionLabel>Workspace</SectionLabel>
        <div className="space-y-1">
          {primaryItems.map((item) => <SidebarLink key={item.to} item={item} collapsed={collapsed} />)}
        </div>

        <SectionLabel>Farm</SectionLabel>
        <div className="space-y-1">
          {farmItems.map((item) => <SidebarLink key={item.to} item={item} collapsed={collapsed} />)}
        </div>

        <SectionLabel>Insights</SectionLabel>
        <div className="space-y-1">
          {insightItems.map((item) => <SidebarLink key={item.to} item={item} collapsed={collapsed} />)}
        </div>

        <SectionLabel>More</SectionLabel>
        <div className="space-y-1">
          {utilityItems.map((item) => <SidebarLink key={item.to} item={item} collapsed={collapsed} />)}
        </div>
      </nav>

      <div className="shrink-0 border-t border-white/10 p-3">
        <SidebarLink
          item={{ to: '/profile', icon: UserRound, label: 'Profile' }}
          collapsed={collapsed}
        />
        <div className="mt-1">
          <SidebarLink
            item={{ to: '/settings', icon: Settings, label: t('settings') }}
            collapsed={collapsed}
          />
        </div>
        <button
          type="button"
          onClick={onToggle}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 px-2 py-2 text-xs font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-300"
          aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}
          aria-expanded={!collapsed}
          title={collapsed ? 'Expand navigation' : 'Collapse navigation'}
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <><ChevronLeft className="h-4 w-4" /> Collapse menu</>}
        </button>
      </div>
    </aside>
  );
}
