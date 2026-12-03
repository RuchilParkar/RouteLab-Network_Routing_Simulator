import React from 'react';
import { useRouteLabStore } from '../../store/useRouteLabStore';

export type AppRoute = 'simulator' | 'compare' | 'learn' | 'quiz';

interface TopBarProps {
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
}

const ROUTES: { id: AppRoute; label: string }[] = [
  { id: 'simulator', label: 'Simulator' },
  { id: 'compare', label: 'Compare' },
  { id: 'learn', label: 'Learn' },
  { id: 'quiz', label: 'Quiz' },
];

export const TopBar: React.FC<TopBarProps> = ({ activeRoute, onNavigate }) => {
  const topologies = useRouteLabStore((s) => s.topologies);
  const activeTopologyId = useRouteLabStore((s) => s.activeTopologyId);
  const selectTopology = useRouteLabStore((s) => s.selectTopology);

  return (
    <header className="flex h-11 w-full shrink-0 items-center justify-between gap-2 border-b border-[#354454] bg-[#171F29] px-2.5 sm:gap-3 sm:px-4">
      <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-6">
        <button
          onClick={() => onNavigate('simulator')}
          className="shrink-0 text-xs font-semibold tracking-[-0.01em] text-[#E8EDF3] transition-colors hover:text-[#64A6E8] sm:text-sm"
        >
          RouteLab
        </button>

        <nav
          className="flex min-w-0 items-center gap-2.5 overflow-x-auto sm:gap-5"
          aria-label="Primary"
        >
          {ROUTES.map((route) => {
            const active = activeRoute === route.id;
            return (
              <button
                key={route.id}
                aria-current={active ? 'page' : undefined}
                onClick={() => onNavigate(route.id)}
                className={`h-11 shrink-0 whitespace-nowrap border-b-2 px-0.5 text-[11px] transition-colors sm:text-xs ${
                  active
                    ? 'border-[#64A6E8] font-medium text-[#E8EDF3]'
                    : 'border-transparent text-[#A5B1BE] hover:text-[#E8EDF3]'
                }`}
              >
                {route.label}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <label htmlFor="topbar-topology-select" className="sr-only">
          Active topology
        </label>
        <select
          id="topbar-topology-select"
          aria-label="Active topology"
          value={activeTopologyId}
          onChange={(e) => selectTopology(e.target.value)}
          className="h-7 max-w-[92px] rounded border border-[#354454] bg-[#10151B] px-1.5 text-[11px] text-[#E8EDF3] transition-colors hover:border-[#64A6E8] sm:max-w-[220px] sm:px-2 sm:text-xs"
        >
          {topologies.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name} ({t.nodes.length}N/{t.edges.length}E)
            </option>
          ))}
        </select>
      </div>
    </header>
  );
};
