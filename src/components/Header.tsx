import { MapPin } from 'lucide-react';
import { useApp } from '@/context/AppContext';

/**
 * Context strip for page-local location. Global branding lives in the app
 * navigation, so individual pages do not repeat the SmartFarm AI logo/header.
 */
export function Header({ showLocation = false }: { showLocation?: boolean }) {
  const { location } = useApp();
  const locationText = [location.city, location.district, location.state]
    .filter(Boolean)
    .join(', ');

  if (!showLocation || !locationText) return null;

  return (
    <div className="relative z-10 mx-auto flex max-w-6xl items-center gap-2 px-4 pb-2 pt-1 text-xs font-medium text-stone-500">
      <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
      <span className="truncate">{locationText}</span>
    </div>
  );
}
