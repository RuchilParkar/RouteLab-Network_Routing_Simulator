import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Play,
  XCircle,
} from 'lucide-react';
import { runAlgorithm } from '../algorithms';
import { NetworkCanvas } from '../components/network/NetworkCanvas';
import {
  MetricTile,
  SectionHeader,
  StatusBadge,
  SurfacePanel,
} from '../components/ui/WorkstationUI';
import { ALGORITHM_LIST, ALGORITHM_MODULES } from '../data/algorithmModules';
import { useRouteLabStore } from '../store/useRouteLabStore';
import type { AlgorithmId, SimulationResult } from '../types/network';
import { getResultStatusMeta } from '../utils/resultStatus';
import { verifySimulationResult } from '../utils/verifyResult';

type ChartMetric = 'cost' | 'hops' | 'visited' | 'explored';

export const AlgorithmComparison: React.FC = () => {
  const getActiveTopology = useRouteLabStore((s) => s.getActiveTopology);
  const sourceNodeId = useRouteLabStore((s) => s.sourceNodeId);
  const destinationNodeId = useRouteLabStore((s) => s.destinationNodeId);
  const setSourceNodeId = useRouteLabStore((s) => s.setSourceNodeId);
  const setDestinationNodeId = useRouteLabStore((s) => s.setDestinationNodeId);

  const topo = getActiveTopology();
  const [inspectAlgo, setInspectAlgo] = useState<AlgorithmId>('dijkstra');
  const [chartMetric, setChartMetric] = useState<ChartMetric>('cost');
  const [runCounter, setRunCounter] = useState<number>(0);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const rafRef = useRef<number | null>(null);

  const validSourceId = topo.nodes.some((n) => n.id === sourceNodeId)
    ? sourceNodeId
    : (topo.nodes[0]?.id ?? '');
  const validDestinationId = topo.nodes.some((n) => n.id === destinationNodeId)
    ? destinationNodeId
    : (topo.nodes[topo.nodes.length - 1]?.id ?? '');

  const nodeLabel = (id: string) =>
    topo.nodes.find((n) => n.id === id)?.label ?? id;

  const handleRunAll = () => {
    setIsRunning(true);
    setRunCounter((c) => c + 1);
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
    }
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = window.requestAnimationFrame(() => {
        setIsRunning(false);
        rafRef.current = null;
      });
    });
  };

  const results: SimulationResult[] = useMemo(() => {
    void runCounter;
    return ALGORITHM_LIST.map((mod) =>
      runAlgorithm(
        mod.id,
        topo.nodes,
        topo.edges,
        validSourceId,
        validDestinationId
      )
    );
  }, [topo.nodes, topo.edges, validSourceId, validDestinationId, runCounter]);

  const foundResults = useMemo(
    () => results.filter((r) => r.status === 'found'),
    [results]
  );

  const bestCostSummary = useMemo(() => {
    if (foundResults.length === 0) return { value: '—', note: 'No valid path' };
    const minCost = Math.min(...foundResults.map((r) => r.totalCost));
    const winners = foundResults
      .filter((r) => r.totalCost === minCost)
      .map((r) => ALGORITHM_MODULES[r.algorithm].shortName);
    return {
      value: `Cost ${minCost}`,
      note: winners.join(', '),
    };
  }, [foundResults]);

  const fewestHopsSummary = useMemo(() => {
    if (foundResults.length === 0) return { value: '—', note: 'No valid path' };
    const minHops = Math.min(...foundResults.map((r) => r.hopCount));
    const winners = foundResults
      .filter((r) => r.hopCount === minHops)
      .map((r) => ALGORITHM_MODULES[r.algorithm].shortName);
    return {
      value: `${minHops} hops`,
      note: winners.join(', '),
    };
  }, [foundResults]);

  const negativeCycleCount = results.filter(
    (r) => r.status === 'negative-cycle'
  ).length;

  const chartValues = useMemo(() => {
    const raw = results.map((r) => {
      let val: number | null = null;
      if (chartMetric === 'cost') {
        val = r.status === 'found' ? r.totalCost : null;
      } else if (chartMetric === 'hops') {
        val = r.status === 'found' ? r.hopCount : null;
      } else if (chartMetric === 'visited') {
        val = r.visitedNodes.length;
      } else {
        val = r.exploredEdges.length;
      }
      return { result: r, val };
    });
    const nums = raw
      .map((item) => item.val)
      .filter((v): v is number => v !== null && Number.isFinite(v));
    const maxVal = nums.length > 0 ? Math.max(...nums, 1) : 1;
    const minVal = nums.length > 0 ? Math.min(...nums, 0) : 0;
    const span = Math.max(1, maxVal - Math.min(0, minVal));
    return { raw, maxVal, span };
  }, [results, chartMetric]);

  const inspectedResult =
    results.find((r) => r.algorithm === inspectAlgo) ?? results[0];
  const inspectedMeta = inspectedResult
    ? getResultStatusMeta(inspectedResult)
    : null;

  return (
    <div className="space-y-6">
      {/* Control Header */}
      <SurfacePanel className="p-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="min-w-0">
            <h1 className="text-lg font-semibold leading-snug tracking-tight text-[#252B36]">
              Compare Routing Algorithms
            </h1>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#667085]">
              Benchmark all six algorithms across cost, hop count, nodes visited, and execution time on {topo.name}.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Source node"
              value={validSourceId}
              onChange={(e) => setSourceNodeId(e.target.value)}
              className="h-8 max-w-full rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] px-2.5 text-xs text-[#252B36]"
            >
              {topo.nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  From: {n.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Destination node"
              value={validDestinationId}
              onChange={(e) => setDestinationNodeId(e.target.value)}
              className="h-8 max-w-full rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] px-2.5 text-xs text-[#252B36]"
            >
              {topo.nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  To: {n.label}
                </option>
              ))}
            </select>
            <button
              onClick={handleRunAll}
              disabled={isRunning}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#4F46E5] px-3.5 text-xs font-medium text-white transition-all duration-150 hover:bg-[#4338CA] active:scale-[0.98] disabled:opacity-50"
            >
              {isRunning ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.5} />
              ) : (
                <Play className="h-3.5 w-3.5" strokeWidth={1.5} />
              )}
              <span>{isRunning ? 'Running...' : 'Run all'}</span>
            </button>
          </div>
        </div>
      </SurfacePanel>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <MetricTile
          label="Lowest-Cost Route"
          value={bestCostSummary.value}
          sublabel={bestCostSummary.note}
          accent="blue"
        />
        <MetricTile
          label="Minimum-Hop Route"
          value={fewestHopsSummary.value}
          sublabel={fewestHopsSummary.note}
          accent="teal"
        />
        <MetricTile
          label="Algorithms Succeeded"
          value={`${foundResults.length} / ${results.length}`}
          sublabel={
            negativeCycleCount > 0
              ? `${negativeCycleCount} detected negative cycle`
              : `${nodeLabel(validSourceId)} → ${nodeLabel(validDestinationId)}`
          }
          accent={
            negativeCycleCount > 0
              ? 'warning'
              : foundResults.length > 0
                ? 'success'
                : 'error'
          }
        />
      </div>

      {/* Live Metric Comparison Chart */}
      <SurfacePanel className="p-5">
        <SectionHeader
          title="Simulation Performance Comparison"
          subtitle="Select a metric to compare across algorithms; click any bar to inspect its route below"
          action={
            <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#E5E7EB] bg-[#F5F6F8] p-1">
              {(
                [
                  { id: 'cost', label: 'Total cost' },
                  { id: 'hops', label: 'Hops' },
                  { id: 'visited', label: 'Visited' },
                  { id: 'explored', label: 'Explored links' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  onClick={() => setChartMetric(m.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-150 ${
                    chartMetric === m.id
                      ? 'bg-[#FFFFFF] text-[#4F46E5]'
                      : 'text-[#667085] hover:text-[#252B36]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          }
        />

        <div className="mt-4 space-y-2.5">
          {chartValues.raw.map(({ result: r, val }) => {
            const mod = ALGORITHM_MODULES[r.algorithm];
            const meta = getResultStatusMeta(r);
            const selected = r.algorithm === inspectAlgo;
            const widthPct =
              val !== null
                ? Math.max(4, Math.round((Math.abs(val) / chartValues.span) * 100))
                : 0;
            return (
              <button
                key={r.algorithm}
                onClick={() => setInspectAlgo(r.algorithm)}
                className={`block w-full rounded-lg border px-3.5 py-2.5 text-left transition-colors duration-150 ${
                  selected
                    ? 'border-[#4F46E5]/40 bg-[#EEF2FF]/65'
                    : 'border-[#E5E7EB] bg-[#F5F6F8] hover:border-[#D1D5DB]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-[#252B36]">{mod.shortName}</span>
                  <span className="text-xs font-medium tabular-nums text-[#667085]">
                    {val !== null ? val : meta.label}
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded bg-[#E5E7EB]">
                  {val !== null ? (
                    <div
                      className={`h-full rounded transition-[width] duration-200 ${
                        selected
                          ? 'bg-[#4F46E5]'
                          : val < 0
                            ? 'bg-[#16A34A]'
                            : 'bg-[#667085]/70'
                      }`}
                      style={{ width: `${Math.min(100, widthPct)}%` }}
                    />
                  ) : (
                    <div
                      className={`h-full w-full ${
                        meta.tone === 'warning'
                          ? 'bg-[#D97706]/25'
                          : 'bg-[#DC2626]/25'
                      }`}
                    />
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </SurfacePanel>

      {/* Comparison Matrix Table */}
      <SurfacePanel className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E5E7EB] bg-[#F5F6F8] text-[11px] font-medium text-[#667085]">
                <th className="px-4 py-3">Algorithm</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Selected path</th>
                <th className="px-4 py-3">Time & Space Complexity</th>
                <th className="px-4 py-3 text-right">Total cost</th>
                <th className="px-4 py-3 text-right">Hops</th>
                <th className="px-4 py-3 text-right">Visited</th>
                <th className="px-4 py-3 text-right">Explored links</th>
                <th className="px-4 py-3 text-right">Runtime</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {results.map((r) => {
                const mod = ALGORITHM_MODULES[r.algorithm];
                const isInspected = r.algorithm === inspectAlgo;
                const statusMeta = getResultStatusMeta(r);
                const verification = verifySimulationResult(
                  r,
                  topo.nodes,
                  topo.edges
                );
                return (
                  <tr
                    key={r.algorithm}
                    onClick={() => setInspectAlgo(r.algorithm)}
                    className={`cursor-pointer transition-colors duration-150 ${
                      isInspected
                        ? 'border-l-2 border-l-[#4F46E5] bg-[#EEF2FF]/50'
                        : 'hover:bg-[#F5F6F8]'
                    }`}
                  >
                    <td className="px-4 py-3">
                      <div className="font-medium text-[#252B36]">
                        {mod.shortName}
                      </div>
                      <div className="text-[11px] text-[#667085]">
                        {mod.category}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {statusMeta.tone === 'success' ? (
                        <span
                          title={verification.label}
                          className="inline-flex items-center gap-1.5 font-medium text-[#15803D]"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                          {statusMeta.label}
                        </span>
                      ) : statusMeta.tone === 'warning' ? (
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#B45309]">
                          <AlertTriangle className="h-3.5 w-3.5 text-[#D97706]" strokeWidth={1.5} />
                          {statusMeta.label}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#B91C1C]">
                          <XCircle className="h-3.5 w-3.5 text-[#DC2626]" strokeWidth={1.5} />
                          {statusMeta.label}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-[#667085]">
                      {r.path.length > 0
                        ? r.path.map(nodeLabel).join(' → ')
                        : (statusMeta.detail ?? '—')}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-mono text-[11px] text-[#252B36]">
                        {mod.timeComplexity}
                      </div>
                      <div className="font-mono text-[10.5px] text-[#667085]">
                        Space {mod.spaceComplexity}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-medium tabular-nums text-[#4F46E5]">
                      {r.status === 'found' ? r.totalCost : '—'}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-[#252B36]">
                      {r.status === 'found' ? r.hopCount : '—'}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-[#252B36]">
                      {r.visitedNodes.length}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-[#252B36]">
                      {r.exploredEdges.length}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#667085]">
                      {r.executionTimeMs.toFixed(2)} ms
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </SurfacePanel>

      {/* Path Preview & Explanatory Summary */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <SurfacePanel className="p-4 lg:col-span-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-[#252B36]">
                Selected path: {ALGORITHM_MODULES[inspectAlgo].shortName}
              </span>
              <StatusBadge tone="neutral" mono>
                Space {ALGORITHM_MODULES[inspectAlgo].spaceComplexity}
              </StatusBadge>
            </div>
            <span
              className={`font-mono font-medium tabular-nums ${
                inspectedResult?.status === 'found'
                  ? 'text-[#4F46E5]'
                  : inspectedMeta?.tone === 'warning'
                    ? 'text-[#B45309]'
                    : 'text-[#B91C1C]'
              }`}
            >
              {inspectedResult?.status === 'found'
                ? `Cost ${inspectedResult.totalCost} · ${inspectedResult.hopCount} hops`
                : (inspectedMeta?.label ?? 'Unreachable')}
            </span>
          </div>

          {inspectedResult &&
            inspectedResult.status !== 'found' &&
            inspectedMeta?.detail && (
              <div
                className={`mb-3 rounded-lg border px-3 py-2 text-xs ${
                  inspectedMeta.tone === 'warning'
                    ? 'border-[#D97706]/30 bg-[#FFFBEB] text-[#B45309]'
                    : 'border-[#DC2626]/25 bg-[#FEF2F2] text-[#B91C1C]'
                }`}
              >
                {inspectedMeta.detail}
              </div>
            )}

          <NetworkCanvas
            nodes={topo.nodes}
            edges={topo.edges}
            sourceNodeId={validSourceId}
            destinationNodeId={validDestinationId}
            highlightedPath={
              inspectedResult?.status === 'found' ? inspectedResult.path : []
            }
            visitedNodeIds={inspectedResult?.visitedNodes ?? []}
            className="h-[360px]"
          />
        </SurfacePanel>

        <SurfacePanel className="space-y-3 p-5 lg:col-span-5">
          <h2 className="text-sm font-semibold text-[#252B36]">
            How Routing Objectives Differ
          </h2>
          <p className="text-xs leading-relaxed text-[#667085]">
            Click any table row or metric bar to visualize how each family selects its route:
          </p>
          <div className="divide-y divide-[#E5E7EB] overflow-hidden rounded-lg border border-[#E5E7EB] bg-[#F5F6F8] text-xs">
            <div className="p-3.5">
              <div className="font-medium text-[#4F46E5]">
                Lowest link cost (Dijkstra, Bellman-Ford, A*, Floyd-Warshall)
              </div>
              <p className="mt-1 leading-relaxed text-[#667085]">
                Minimizes total edge weight sum, choosing lower-cost multi-hop routes over costly direct links.
              </p>
            </div>
            <div className="p-3.5">
              <div className="font-medium text-[#15803D]">
                Fewest hops (BFS)
              </div>
              <p className="mt-1 leading-relaxed text-[#667085]">
                Ignores numeric weights and minimizes edge transitions between source and destination.
              </p>
            </div>
            <div className="p-3.5">
              <div className="font-medium text-[#252B36]">
                First discovered path (DFS)
              </div>
              <p className="mt-1 leading-relaxed text-[#667085]">
                Explores depth-first to verify reachability without optimizing total weight or hop count.
              </p>
            </div>
          </div>
        </SurfacePanel>
      </div>
    </div>
  );
};
