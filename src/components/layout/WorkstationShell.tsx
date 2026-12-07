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
  shortDesc: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    shortDesc: 'Workstation overview',
    icon: LayoutDashboard,
  },
  {
    id: 'simulator',
    label: 'Simulator',
    shortDesc: 'Routing, edit & failure lab',
    icon: Activity,
  },
  {
    id: 'compare',
    label: 'Compare',
    shortDesc: 'Benchmark 6 algorithms',
    icon: GitCompare,
  },
  {
    id: 'learn',
    label: 'Learn',
    shortDesc: 'Guided modules & traces',
    icon: BookOpen,
  },
  {
    id: 'challenges',
    label: 'Challenges',
    shortDesc: 'Path & failure labs',
    icon: Award,
  },
  {
    id: 'quiz',
    label: 'Quiz',
    shortDesc: '10–40 question assessment',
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
    <div className="flex h-screen w-full overflow-hidden bg-[#F7F8FA] text-[#252B36]">
      {/* Desktop Collapsible White Sidebar */}
      <aside
        aria-label="Primary navigation"
        className={`hidden md:flex shrink-0 flex-col border-r border-[#E8EBF0] bg-[#FFFFFF] transition-[width] duration-200 ${
          collapsed ? 'w-[64px]' : 'w-[224px]'
        }`}
      >
        {/* Brand Header */}
        <div className="flex h-12 items-center justify-between border-b border-[#E8EBF0] px-3">
          <button
            onClick={() => handleSelectRoute('dashboard')}
            title="RouteLab Dashboard"
            className="flex min-w-0 items-center gap-2.5 text-left"
          >
            <img
              src="/routelab-logo.jpg"
              alt="RouteLab"
              className="h-7 w-7 shrink-0 rounded-md border border-[#E8EBF0] object-cover"
            />
            {!collapsed && (
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-sm font-semibold tracking-tight text-[#252B36]">
                    RouteLab
                  </span>
                  <span className="rounded border border-[#456FE8]/20 bg-[#EDF2FF] px-1 font-mono text-[10px] font-medium text-[#456FE8]">
                    2.1
                  </span>
                </div>
                <div className="truncate text-[10px] text-[#64748B]">
                  Routing Workstation
                </div>
              </div>
            )}
          </button>

          {!collapsed && (
            <button
              onClick={() => setCollapsed(true)}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#64748B] transition-colors hover:bg-[#F1F3F6] hover:text-[#252B36]"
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
                title={collapsed ? `${item.label} — ${item.shortDesc}` : item.shortDesc}
                className={`group relative flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-xs transition-colors ${
                  active
                    ? 'bg-[#EDF2FF] font-medium text-[#456FE8]'
                    : 'text-[#64748B] hover:bg-[#F1F3F6] hover:text-[#252B36]'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-r bg-[#456FE8]"
                  />
                )}
                <Icon
                  className={`h-4 w-4 shrink-0 transition-colors ${
                    active ? 'text-[#456FE8]' : 'text-[#64748B] group-hover:text-[#252B36]'
                  }`}
                  strokeWidth={1.5}
                />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {/* Sidebar Footer */}
        <div className="border-t border-[#E8EBF0] p-2">
          {collapsed ? (
            <button
              onClick={() => setCollapsed(false)}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="flex h-8 w-full items-center justify-center rounded-md border border-[#E8EBF0] bg-[#F7F8FA] text-[#64748B] transition-colors hover:border-[#D9DEE7] hover:text-[#252B36]"
            >
              <PanelLeftOpen className="h-4 w-4" strokeWidth={1.5} />
            </button>
          ) : (
            <div className="rounded-md border border-[#E8EBF0] bg-[#F7F8FA] px-2.5 py-2 text-[11px]">
              <div className="flex items-center justify-between text-[#64748B]">
                <span>Active topology</span>
                <span
                  className={`inline-block h-1.5 w-1.5 rounded-full ${
                    downCount > 0 ? 'bg-[#D99A35]' : 'bg-[#16A085]'
                  }`}
                />
              </div>
              <div className="mt-0.5 truncate font-medium text-[#252B36]">
                {activeTopo.name}
              </div>
              <div className="mt-1 font-mono text-[10px] tabular-nums text-[#64748B]">
                {activeTopo.nodes.length} nodes · {activeTopo.edges.length} links
                {downCount > 0 ? ` · ${downCount} down` : ''}
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top White Utility Header */}
        <header className="flex h-12 w-full shrink-0 items-center justify-between gap-2 border-b border-[#E8EBF0] bg-[#FFFFFF] px-3 sm:px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#E8EBF0] bg-[#FFFFFF] text-[#64748B] hover:bg-[#F1F3F6] hover:text-[#252B36] md:hidden"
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
                className="h-6 w-6 rounded border border-[#E8EBF0] object-cover"
              />
              <span className="text-xs font-semibold text-[#252B36]">RouteLab</span>
            </button>

            <div className="hidden md:flex items-center gap-2.5 min-w-0">
              <span className="text-xs font-semibold text-[#252B36]">
                {activeNav.label}
              </span>
              <span className="text-[#D9DEE7]">/</span>
              <span className="truncate text-xs text-[#64748B]">
                {activeNav.shortDesc}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="hidden lg:flex items-center gap-1.5 rounded-md border border-[#E8EBF0] bg-[#F7F8FA] px-2 py-1 font-mono text-[11px] tabular-nums text-[#64748B]">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  downCount > 0 ? 'bg-[#D99A35]' : 'bg-[#16A085]'
                }`}
              />
              <span>{activeTopo.nodes.length}N</span>
              <span>·</span>
              <span>{activeTopo.edges.length}E</span>
              {downCount > 0 && (
                <span className="text-[#A46B13]">· {downCount} down</span>
              )}
            </div>

            <label htmlFor="topbar-topology-select" className="sr-only">
              Active topology
            </label>
            <select
              id="topbar-topology-select"
              aria-label="Active topology"
              value={activeTopologyId}
              onChange={(e) => selectTopology(e.target.value)}
              className="h-8 max-w-[140px] rounded-md border border-[#D9DEE7] bg-[#FFFFFF] px-2 text-xs text-[#252B36] transition-colors hover:border-[#94A3B8] sm:max-w-[240px]"
            >
              {topologies.map((t) => (
                <option key={t.id} value={t.id} className="bg-[#FFFFFF] text-[#252B36]">
                  {t.name} ({t.nodes.length}N/{t.edges.length}E)
                </option>
              ))}
            </select>
          </div>
        </header>

        {/* White Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="border-b border-[#E8EBF0] bg-[#FFFFFF] p-2 md:hidden"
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
                    className={`flex items-center gap-2 rounded-md border px-2.5 py-2 text-xs transition-colors ${
                      active
                        ? 'border-[#456FE8]/30 bg-[#EDF2FF] font-medium text-[#456FE8]'
                        : 'border-[#E8EBF0] bg-[#F7F8FA] text-[#64748B] hover:bg-[#F1F3F6] hover:text-[#252B36]'
                    }`}
                  >
                    <Icon
                      className={`h-3.5 w-3.5 shrink-0 ${
                        active ? 'text-[#456FE8]' : 'text-[#64748B]'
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
        <main className="min-h-0 flex-1 overflow-y-auto bg-[#F7F8FA]">{children}</main>
      </div>
    </div>
  );
};
