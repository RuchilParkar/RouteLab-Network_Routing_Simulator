import { lazy, Suspense, useCallback, useState } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import { MotionConfig } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import {
  type AppRoute,
  WorkstationShell,
} from './components/layout/WorkstationShell';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { ToastContainer } from './components/ui/ToastBanner';
import type { SimulatorLaunchMode } from './pages/Dashboard';
import { useRouteLabStore } from './store/useRouteLabStore';
import { loadSessionState, saveSessionState } from './utils/storage';

const Dashboard = lazy(() =>
  import('./pages/Dashboard').then((m) => ({ default: m.Dashboard }))
);
const Simulator = lazy(() =>
  import('./pages/Simulator').then((m) => ({ default: m.Simulator }))
);
const Compare = lazy(() =>
  import('./pages/AlgorithmComparison').then((m) => ({
    default: m.AlgorithmComparison,
  }))
);
const Learn = lazy(() =>
  import('./pages/Learn').then((m) => ({ default: m.Learn }))
);
const Challenges = lazy(() =>
  import('./pages/Challenges').then((m) => ({ default: m.Challenges }))
);
const Quiz = lazy(() =>
  import('./pages/Quiz').then((m) => ({ default: m.Quiz }))
);

export function App() {
  const initialSession = loadSessionState();
  const [route, setRouteState] = useState<AppRoute>(initialSession.activeRoute);
  const [simulatorMode, setSimulatorModeState] = useState<SimulatorLaunchMode>(
    initialSession.simulatorMode
  );
  const setSelectedAlgorithm = useRouteLabStore((s) => s.setSelectedAlgorithm);
  const activeTopologyId = useRouteLabStore((s) => s.activeTopologyId);

  const setRoute = useCallback((next: AppRoute) => {
    setRouteState(next);
    saveSessionState({ activeRoute: next });
  }, []);

  const setSimulatorMode = useCallback((next: SimulatorLaunchMode) => {
    setSimulatorModeState(next);
    saveSessionState({ simulatorMode: next });
  }, []);

  const renderPage = () => {
    switch (route) {
      case 'dashboard':
        return (
          <Dashboard
            onLaunchSimulator={(opts) => {
              if (opts?.mode) setSimulatorMode(opts.mode);
              if (opts?.algorithm) setSelectedAlgorithm(opts.algorithm);
              setRoute('simulator');
            }}
            onNavigateCompare={() => setRoute('compare')}
            onNavigateLearn={() => setRoute('learn')}
            onNavigateChallenges={() => setRoute('challenges')}
            onNavigateQuiz={() => setRoute('quiz')}
          />
        );
      case 'simulator':
        return (
          <Simulator mode={simulatorMode} onModeChange={setSimulatorMode} />
        );
      case 'compare':
        return (
          <div className="mx-auto max-w-[1360px] p-4 sm:p-6">
            <Compare key={activeTopologyId} />
          </div>
        );
      case 'learn':
        return (
          <Learn
            onOpenInSimulator={(id) => {
              setSelectedAlgorithm(id);
              setSimulatorMode('simulate');
              setRoute('simulator');
            }}
          />
        );
      case 'challenges':
        return (
          <div className="mx-auto max-w-[1360px] p-4 sm:p-6">
            <Challenges />
          </div>
        );
      case 'quiz':
        return <Quiz />;
    }
  };

  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <ReactFlowProvider>
          <WorkstationShell activeRoute={route} onNavigate={setRoute}>
            <Suspense
              fallback={
                <div
                  role="status"
                  className="mx-auto max-w-[1360px] space-y-4 p-4 sm:p-6"
                >
                  <div className="flex items-center gap-2 text-xs font-medium text-[#667085]">
                    <Loader2 className="h-4 w-4 animate-spin text-[#4F46E5]" strokeWidth={1.5} />
                    <span>Loading view...</span>
                  </div>
                  <div className="h-32 rounded-xl border border-[#E5E7EB] bg-[#FFFFFF]" />
                  <div className="h-64 rounded-xl border border-[#E5E7EB] bg-[#FFFFFF]" />
                </div>
              }
            >
              {renderPage()}
            </Suspense>
          </WorkstationShell>
          <ToastContainer />
        </ReactFlowProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}

export default App;
