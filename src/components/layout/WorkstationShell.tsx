import React, { useState } from 'react';
import {
  Activity,
  Award,
  BookOpen,
  GitCompare,
  HelpCircle,
  LayoutDashboard,
  Menu,
  X,
} from 'lucide-react';
import { createSampleTopology } from '../../data/sampleNetwork';
import { useRouteLabStore } from '../../store/useRouteLabStore';

export type AppRoute =
  | 'dashboard'
  | 'simulator'
  | 'compare'
  | 'learn'
  | 'challenges'
  | 'quiz';

interface NavItem {
  id: AppRoute;
  label: string;
  pageTitle: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    pageTitle: 'Engineering Overview',
    icon: LayoutDashboard,
  },
  {
    id: 'simulator',
    label: 'Simulator',
    pageTitle: 'Interactive Topology Simulator',
    icon: Activity,
  },
  {
    id: 'compare',
    label: 'Compare',
    pageTitle: 'Algorithm Benchmark',
    icon: GitCompare,
  },
  {
    id: 'learn',
    label: 'Learn',
    pageTitle: 'Algorithm Guides',
    icon: BookOpen,
  },
  {
    id: 'challenges',
    label: 'Challenges',
    pageTitle: 'Routing Challenges',
    icon: Award,
  },
  {
    id: 'quiz',
    label: 'Quiz',
    pageTitle: 'Assessment Quiz',
    icon: HelpCircle,
  },
];

interface WorkstationShellProps {
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  children: React.ReactNode;
}

export const WorkstationShell: React.FC<WorkstationShellProps> = ({
  activeRoute,
  onNavigate,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const topologies = useRouteLabStore((s) => s.topologies);
  const activeTopologyId = useRouteLabStore((s) => s.activeTopologyId);
  const selectTopology = useRouteLabStore((s) => s.selectTopology);

  const activeTopo =
    topologies.find((t) => t.id === activeTopologyId) ??
    topologies[0] ??
    createSampleTopology();
  const downCount =
    activeTopo.nodes.filter((n) => n.status === 'failed').length +
    activeTopo.edges.filter((e) => e.status === 'failed').length;

  const handleSelectRoute = (route: AppRoute) => {
    onNavigate(route);
    setMobileMenuOpen(false);
  };

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-[#F3F2ED] text-[#202A35]">
      {/* Precision Top Workstation Navigation */}
      <header className="flex h-12 w-full shrink-0 items-center justify-between gap-3 border-b border-[#D9D9D2] bg-[#FFFFFF] px-3 sm:px-5">
        <div className="flex h-full min-w-0 items-center gap-3">
          <button
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={
              mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'
            }
            aria-expanded={mobileMenuOpen}
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded border border-[#D9D9D2] bg-[#FFFFFF] text-[#68717D] hover:bg-[#EAE9E3] hover:text-[#202A35] md:hidden"
          >
            {mobileMenuOpen ? (
              <X className="h-4 w-4" strokeWidth={1.5} />
            ) : (
              <Menu className="h-4 w-4" strokeWidth={1.5} />
            )}
          </button>

          <button
            onClick={() => handleSelectRoute('dashboard')}
            title="RouteLab Engineering Overview"
            className="flex shrink-0 items-center gap-2 text-left"
          >
            <img
              src="/routelab-logo.jpg"
              alt="RouteLab"
              className="h-6 w-6 shrink-0 rounded border border-[#D9D9D2] object-cover"
            />
            <span className="text-sm font-semibold tracking-tight text-[#202A35]">
              RouteLab
            </span>
          </button>

          <span
            aria-hidden="true"
            className="hidden h-5 w-px bg-[#D9D9D2] md:block"
          />

          <nav
            aria-label="Primary navigation"
            className="hidden h-full items-stretch gap-1 md:flex"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeRoute === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleSelectRoute(item.id)}
                  aria-current={active ? 'page' : undefined}
                  title={item.pageTitle}
                  className={`relative flex items-center gap-1.5 border-b-2 px-2.5 text-xs transition-colors duration-150 ${
                    active
                      ? 'border-[#315BEA] font-semibold text-[#202A35]'
                      : 'border-transparent font-medium text-[#68717D] hover:text-[#202A35]'
                  }`}
                >
                  <Icon
                    className={`h-3.5 w-3.5 shrink-0 ${
                      active ? 'text-[#315BEA]' : 'text-[#68717D]'
                    }`}
                    strokeWidth={1.5}
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Right Topology Switcher & Status */}
        <div className="flex shrink-0 items-center gap-2.5">
          <span
            title={
              downCount > 0
                ? `${downCount} component(s) failed in active topology`
                : 'Active topology links healthy'
            }
            className={`hidden h-2 w-2 rounded-full sm:inline-block ${
              downCount > 0 ? 'bg-[#E59A42]' : 'bg-[#25845A]'
            }`}
          />
          <label htmlFor="topbar-topology-select" className="sr-only">
            Active topology
          </label>
          <select
            id="topbar-topology-select"
            aria-label="Active topology"
            value={activeTopologyId}
            onChange={(e) => selectTopology(e.target.value)}
            className="h-7 max-w-[165px] rounded border border-[#D9D9D2] bg-[#F3F2ED]/65 px-2 text-xs tabular-nums text-[#202A35] transition-colors hover:border-[#BFC0B8] sm:max-w-[270px]"
          >
            {topologies.map((t) => (
              <option key={t.id} value={t.id} className="bg-[#FFFFFF] text-[#202A35]">
                {t.name} ({t.nodes.length}N / {t.edges.length}E)
              </option>
            ))}
          </select>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="border-b border-[#D9D9D2] bg-[#FFFFFF] p-2.5 md:hidden"
        >
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeRoute === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleSelectRoute(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center gap-2 rounded border px-2.5 py-2 text-xs transition-colors ${
                    active
                      ? 'border-[#315BEA]/40 bg-[#EBF0FD] font-semibold text-[#315BEA]'
                      : 'border-[#D9D9D2] bg-[#F3F2ED]/60 text-[#68717D] hover:bg-[#EAE9E3] hover:text-[#202A35]'
                  }`}
                >
                  <Icon
                    className={`h-3.5 w-3.5 shrink-0 ${
                      active ? 'text-[#315BEA]' : 'text-[#68717D]'
                    }`}
                    strokeWidth={1.5}
                  />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* Active Workspace Viewport */}
      <main className="min-h-0 flex-1 overflow-y-auto bg-[#F3F2ED]">{children}</main>
    </div>
  );
};
