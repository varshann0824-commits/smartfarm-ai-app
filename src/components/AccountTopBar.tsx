import { NavLink } from 'react-router-dom';
import { BrandMark } from '@/components/BrandMark';

export function AccountTopBar() {
  return (
    <header className="sticky top-0 z-50 flex h-14 items-center border-b border-stone-200/80 bg-white/95 px-4 shadow-[0_1px_3px_rgba(15,23,42,0.03)] backdrop-blur md:hidden">
      <NavLink
        to="/talk"
        className="flex min-h-12 items-center gap-2.5 rounded-xl pr-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700"
        aria-label="SmartFarm AI assistant"
      >
        <BrandMark size={36} className="rounded-xl" />
        <span className="flex min-w-0 flex-col">
          <span className="font-display text-[15px] font-bold leading-tight text-stone-900">SmartFarm <span className="text-emerald-700">AI</span></span>
          <span className="mt-0.5 text-[10px] font-medium uppercase tracking-[0.1em] text-stone-400">FarmPilot</span>
        </span>
      </NavLink>
    </header>
  );
}
