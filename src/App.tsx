import { lazy, Suspense, useState } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import { MotionConfig } from 'framer-motion';
import { type AppRoute, TopBar } from './components/layout/TopBar';
import { useRouteLabStore } from './store/useRouteLabStore';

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
const Quiz = lazy(() =>
  import('./pages/Challenges').then((m) => ({ default: m.Challenges }))
);

export function App() {
  const [route, setRoute] = useState<AppRoute>('simulator');
  const setSelectedAlgorithm = useRouteLabStore((s) => s.setSelectedAlgorithm);
  const activeTopologyId = useRouteLabStore((s) => s.activeTopologyId);

  const renderPage = () => {
    switch (route) {
      case 'simulator':
        return <Simulator />;
      case 'compare':
        return (
          <div className="mx-auto max-w-[1280px] p-4 lg:p-5">
            <Compare key={activeTopologyId} />
          </div>
        );
      case 'learn':
        return (
          <Learn
            onOpenInSimulator={(id) => {
              setSelectedAlgorithm(id);
              setRoute('simulator');
            }}
          />
        );
      case 'quiz':
        return (
          <div className="mx-auto max-w-[1280px] p-4 lg:p-5">
            <Quiz />
          </div>
        );
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <ReactFlowProvider>
        <div className="flex min-h-screen flex-col bg-[#10151B] text-[#E8EDF3]">
          <TopBar activeRoute={route} onNavigate={setRoute} />
          <main className="flex-1">
            <Suspense
              fallback={
                <div className="flex h-64 items-center justify-center text-xs text-[#758496]">
                  Loading...
                </div>
              }
            >
              {renderPage()}
            </Suspense>
          </main>
        </div>
      </ReactFlowProvider>
    </MotionConfig>
  );
}

export default App;
