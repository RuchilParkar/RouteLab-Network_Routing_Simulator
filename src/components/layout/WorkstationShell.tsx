import React, { useState } from 'react';
import {
  Activity,
  Award,
  BookOpen,
  GitCompare,
  HelpCircle,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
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
    pageTitle: 'Network Simulation Overview',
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
    pageTitle: 'Compare Routing Algorithms',
    icon: GitCompare,
  },
  {
    id: 'learn',
    label: 'Learn',
    pageTitle: 'Routing Algorithm Guides',
    icon: BookOpen,
  },
  {
    id: 'challenges',
    label: 'Challenges',
    pageTitle: 'Hands-On Routing Challenges',
    icon: Award,
  },
  {
    id: 'quiz',
    label: 'Quiz',
    pageTitle: 'Routing & Algorithms Assessment',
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
  const [collapsed, setCollapsed] = useState(false);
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
  const activeNav = NAV_ITEMS.find((n) => n.id === activeRoute) ?? NAV_ITEMS[0];

  const handleSelectRoute = (route: AppRoute) => {
    onNavigate(route);
    setMobileMenuOpen(false);
  };

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#F5F6F8] text-[#252B36]">
      {/* Desktop Collapsible White Sidebar */}
      <aside
        aria-label="Primary navigation"
        className={`hidden md:flex shrink-0 flex-col border-r border-[#E5E7EB] bg-[#FFFFFF] transition-[width] duration-200 ${
          collapsed ? 'w-[64px]' : 'w-[224px]'
        }`}
      >
        {/* Brand Header */}
        <div className="flex h-12 items-center justify-between border-b border-[#E5E7EB] px-3">
          <button
            onClick={() => handleSelectRoute('dashboard')}
            title="RouteLab Overview"
            className="flex min-w-0 items-center gap-2.5 text-left"
          >
            <img
              src="/routelab-logo.jpg"
              alt="RouteLab"
              className="h-7 w-7 shrink-0 rounded-lg border border-[#E5E7EB] object-cover"
            />
            {!collapsed && (
              <span className="truncate text-sm font-semibold tracking-tight text-[#252B36]">
                RouteLab
              </span>
            )}
          </button>

          {!collapsed && (
            <button
              onClick={() => setCollapsed(true)}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#667085] transition-colors duration-150 hover:bg-[#F5F6F8] hover:text-[#252B36]"
            >
              <PanelLeftClose className="h-4 w-4" strokeWidth={1.5} />
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-1 p-2" aria-label="Workspace routes">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeRoute === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleSelectRoute(item.id)}
                aria-current={active ? 'page' : undefined}
                title={collapsed ? item.pageTitle : undefined}
                className={`group relative flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-xs transition-colors duration-150 ${
                  active
                    ? 'bg-[#EEF2FF] font-medium text-[#4F46E5]'
                    : 'text-[#667085] hover:bg-[#F5F6F8] hover:text-[#252B36]'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-r bg-[#4F46E5]"
                  />
                )}
                <Icon
                  className={`h-4 w-4 shrink-0 transition-colors ${
                    active ? 'text-[#4F46E5]' : 'text-[#667085] group-hover:text-[#252B36]'
                  }`}
                  strokeWidth={1.5}
                />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {/* Sidebar Footer */}
        <div className="border-t border-[#E5E7EB] p-2">
          {collapsed ? (
            <button
              onClick={() => setCollapsed(false)}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="flex h-8 w-full items-center justify-center rounded-lg border border-[#E5E7EB] bg-[#F5F6F8] text-[#667085] transition-colors hover:border-[#D1D5DB] hover:text-[#252B36]"
            >
              <PanelLeftOpen className="h-4 w-4" strokeWidth={1.5} />
            </button>
          ) : (
            <div className="rounded-lg border border-[#E5E7EB] bg-[#F5F6F8] px-3 py-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-medium text-[#252B36]">
                  {activeTopo.name}
                </span>
                <span
                  title={downCount > 0 ? `${downCount} component(s) failed` : 'All components active'}
                  className={`inline-block h-2 w-2 shrink-0 rounded-full ${
                    downCount > 0 ? 'bg-[#D97706]' : 'bg-[#16A34A]'
                  }`}
                />
              </div>
              <div className="mt-0.5 text-[11px] tabular-nums text-[#667085]">
                {activeTopo.nodes.length} nodes · {activeTopo.edges.length} links
                {downCount > 0 ? ` · ${downCount} down` : ''}
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Utility Header */}
        <header className="flex h-12 w-full shrink-0 items-center justify-between gap-3 border-b border-[#E5E7EB] bg-[#FFFFFF] px-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] text-[#667085] hover:bg-[#F5F6F8] hover:text-[#252B36] md:hidden"
            >
              {mobileMenuOpen ? (
                <X className="h-4 w-4" strokeWidth={1.5} />
              ) : (
                <Menu className="h-4 w-4" strokeWidth={1.5} />
              )}
            </button>

            <button
              onClick={() => handleSelectRoute('dashboard')}
              className="flex items-center gap-2 md:hidden"
            >
              <img
                src="/routelab-logo.jpg"
                alt="RouteLab"
                className="h-6 w-6 rounded-md border border-[#E5E7EB] object-cover"
              />
              <span className="text-xs font-semibold text-[#252B36]">RouteLab</span>
            </button>

            <h2 className="hidden truncate text-xs font-semibold text-[#252B36] md:block">
              {activeNav.pageTitle}
            </h2>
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
              className="h-8 max-w-[155px] rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] px-2.5 text-xs tabular-nums text-[#252B36] transition-colors hover:border-[#667085] sm:max-w-[260px]"
            >
              {topologies.map((t) => (
                <option key={t.id} value={t.id} className="bg-[#FFFFFF] text-[#252B36]">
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
            className="border-b border-[#E5E7EB] bg-[#FFFFFF] p-2.5 md:hidden"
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
                    className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs transition-colors ${
                      active
                        ? 'border-[#4F46E5]/30 bg-[#EEF2FF] font-medium text-[#4F46E5]'
                        : 'border-[#E5E7EB] bg-[#F5F6F8] text-[#667085] hover:bg-[#E5E7EB]/60 hover:text-[#252B36]'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active ? 'text-[#4F46E5]' : 'text-[#667085]'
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

        {/* Active Workspace View */}
        <main className="min-h-0 flex-1 overflow-y-auto bg-[#F5F6F8]">{children}</main>
      </div>
    </div>
  );
};
