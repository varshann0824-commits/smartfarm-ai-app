import { NavLink, useLocation } from 'react-router-dom';
import { Home, TrendingUp, Mic, CloudSun, MoreHorizontal } from 'lucide-react';
import { useApp } from '@/context/AppContext';

const MORE_ROUTES = [
  '/more', '/profit', '/schemes', '/support', '/soil', '/settings',
  '/farm-tasks', '/history', '/notifications', '/profile',
  '/crop-recommendation', '/sell-crop', '/crop-health',
  '/crop-monitoring', '/safety',
];

export function BottomNav() {
  const { t } = useApp();
  const location = useLocation();

  // Keep onboarding, welcome, authentication and farmer setup distraction-free.
  const hiddenRoutes = ['/', '/auth', '/onboarding', '/farmer-details'];
  if (hiddenRoutes.includes(location.pathname) || location.pathname.startsWith('/dev/')) return null;

  const items = [
    { to: '/dashboard', icon: Home, label: t('home'), end: true },
    { to: '/market', icon: TrendingUp, label: t('market') },
    { to: '/talk', icon: Mic, label: t('talk'), featured: true },
    { to: '/weather', icon: CloudSun, label: t('weather') },
    { to: '/more', icon: MoreHorizontal, label: t('more') },
  ];

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-30 border-t border-stone-200/90 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_28px_rgba(18,23,20,0.08)] backdrop-blur-xl md:hidden"
      aria-label="Mobile navigation"
    >
      <div className="mx-auto flex h-[72px] max-w-xl items-end justify-around px-2">
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            aria-label={item.label}
            className={({ isActive }) => {
              const active = item.to === '/more'
                ? MORE_ROUTES.includes(location.pathname)
                : isActive;
              return `relative flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1 rounded-t-xl pb-2 pt-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-green-600 ${
                item.featured
                  ? active ? 'text-green-800' : 'text-green-800'
                  : active ? 'text-green-800' : 'text-stone-500 hover:text-stone-800'
              }`;
            }}
          >
            {({ isActive }) => {
              const active = item.to === '/more'
                ? MORE_ROUTES.includes(location.pathname)
                : isActive;
              return (
                <>
                  {item.featured ? (
                    <span className={`-mt-5 flex h-12 w-12 items-center justify-center rounded-2xl border-[3px] border-white bg-gradient-to-br from-green-600 to-emerald-800 text-lime-100 shadow-[0_7px_18px_rgba(22,101,52,0.35)] transition-transform ${active ? 'scale-105 ring-2 ring-green-200' : ''}`}>
                      <item.icon className="h-6 w-6 stroke-[2.5]" />
                    </span>
                  ) : (
                    <item.icon className={`h-5 w-5 ${active ? 'stroke-[2.5]' : ''}`} />
                  )}
                  <span className={`max-w-full truncate text-[11px] ${item.featured ? 'font-bold' : active ? 'font-semibold' : 'font-medium'}`}>
                    {item.label}
                  </span>
                  {active && !item.featured && <span className="absolute bottom-0 h-0.5 w-6 rounded-full bg-green-700" />}
                </>
              );
            }}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
