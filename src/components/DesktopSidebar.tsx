import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Building,
  CircleHelp,
  CloudSun,
  ClipboardList,
  FlaskConical,
  History,
  Landmark,
  Leaf,
  Mic,
  ShieldAlert,
  ShoppingBasket,
  Sprout,
  Wallet,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useApp } from '@/context/AppContext';

type NavItem = { to: string; label: string; icon: LucideIcon };
type Section = { title: string; items: NavItem[] };

export function DesktopSidebar() {
  const [hovered, setHovered] = useState(false);
  const [focusWithin, setFocusWithin] = useState(false);
  const expanded = hovered || focusWithin;
  const { t } = useApp();
  const { pathname } = useLocation();
  const asideRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (asideRef.current && !asideRef.current.contains(event.target as Node)) {
        setHovered(false);
        setFocusWithin(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setHovered(false);
        setFocusWithin(false);
        asideRef.current?.querySelector<HTMLAnchorElement>('a')?.blur();
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  if (['/', '/auth', '/onboarding', '/farmer-details'].includes(pathname) || pathname.startsWith('/dev/')) {
    return null;
  }

  const sections: Section[] = [
    {
      title: 'Assistant',
      items: [{ to: '/talk', label: t('talkToAI'), icon: Mic }],
    },
    {
      title: 'Insights',
      items: [
        { to: '/weather', label: t('weather'), icon: CloudSun },
        { to: '/market', label: t('marketPrice'), icon: BarChart3 },
        { to: '/safety', label: 'Safety Alerts', icon: ShieldAlert },
      ],
    },
    {
      title: 'Farm',
      items: [
        { to: '/crop-health', label: t('cropHealth'), icon: Leaf },
        { to: '/crop-recommendation', label: 'Crop Guidance', icon: Sprout },
        { to: '/farm-tasks', label: 'Farm Tasks', icon: ClipboardList },
        { to: '/sell-crop', label: t('sellCrop'), icon: ShoppingBasket },
      ],
    },
    {
      title: 'More',
      items: [
        { to: '/schemes', label: 'Government Schemes', icon: Landmark },
        { to: '/soil', label: 'Soil Testing', icon: FlaskConical },
        { to: '/support', label: 'Farmer Support', icon: Building },
        { to: '/profit', label: 'Profit Calculator', icon: Wallet },
        { to: '/history', label: 'Analysis History', icon: History },
        { to: '/notifications', label: 'Notifications', icon: Bell },
        { to: '/more', label: 'Help & About', icon: CircleHelp },
      ],
    },
  ];

  return (
    <aside
      ref={asideRef}
      className={`fixed bottom-0 left-0 top-16 z-[60] hidden flex-col border-r border-stone-200 bg-white text-stone-700 shadow-sm transition-[width] duration-200 motion-reduce:transition-none md:flex ${expanded ? 'w-[232px] shadow-lg' : 'w-[68px]'}`}
      aria-label="Main navigation"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setFocusWithin(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setFocusWithin(false);
        }
      }}
    >
      <nav
        className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-2 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        aria-label="Application sections"
      >
        {sections.map((section) => (
          <section key={section.title} className="shrink-0">
            {expanded && (
              <h2 className="flex h-4 items-center px-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-stone-500">
                {section.title}
              </h2>
            )}
            <div className="space-y-0.5">
              {section.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => {
                    setHovered(false);
                    setFocusWithin(false);
                  }}
                  title={!expanded ? item.label : undefined}
                  aria-label={item.label}
                  className={({ isActive }) =>
                    `flex h-7 min-h-7 w-full items-center rounded-lg text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-green-700 ${expanded ? 'gap-2.5 px-2.5' : 'justify-center'} ${isActive ? 'bg-green-100 font-semibold text-green-900' : 'text-stone-600 hover:bg-stone-100 hover:text-green-900'}`
                  }
                >
                  <item.icon className="h-[17px] w-[17px] shrink-0" aria-hidden="true" />
                  {expanded && <span className="min-w-0 truncate">{item.label}</span>}
                </NavLink>
              ))}
            </div>
          </section>
        ))}
      </nav>
    </aside>
  );
}
