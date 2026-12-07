import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Play, XCircle } from 'lucide-react';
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

  const validSourceId = topo.nodes.some((n) => n.id === sourceNodeId)
    ? sourceNodeId
    : (topo.nodes[0]?.id ?? '');
  const validDestinationId = topo.nodes.some((n) => n.id === destinationNodeId)
    ? destinationNodeId
    : (topo.nodes[topo.nodes.length - 1]?.id ?? '');

  const nodeLabel = (id: string) =>
    topo.nodes.find((n) => n.id === id)?.label ?? id;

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
    <div className="space-y-4">
      {/* Control Header */}
      <SurfacePanel className="p-4">
        <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
          <div>
            <h1 className="text-base font-semibold text-[#252B36]">
              Algorithm comparison
            </h1>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Execute all six routing algorithms against the active topology and compare cost, hops, traversal count, and edge cases.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Source node"
              value={sourceNodeId}
              onChange={(e) => setSourceNodeId(e.target.value)}
              className="h-8 max-w-full rounded-md border border-[#D9DEE7] bg-[#FFFFFF] px-2 text-xs text-[#252B36]"
            >
              {topo.nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  From: {n.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Destination node"
              value={destinationNodeId}
              onChange={(e) => setDestinationNodeId(e.target.value)}
              className="h-8 max-w-full rounded-md border border-[#D9DEE7] bg-[#FFFFFF] px-2 text-xs text-[#252B36]"
            >
              {topo.nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  To: {n.label}
                </option>
              ))}
            </select>
            <button
              onClick={() => setRunCounter((c) => c + 1)}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#456FE8] px-3 text-xs font-medium text-white transition-colors hover:bg-[#355DD0]"
            >
              <Play className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Run all</span>
            </button>
          </div>
        </div>
      </SurfacePanel>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <MetricTile
          label="Lowest Cost Result"
          value={bestCostSummary.value}
          sublabel={bestCostSummary.note}
          accent="blue"
        />
        <MetricTile
          label="Minimum Hop Result"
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
              : `${nodeLabel(sourceNodeId)} → ${nodeLabel(destinationNodeId)}`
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
      <SurfacePanel className="p-4">
        <SectionHeader
          title="Execution Metrics Breakdown"
          subtitle="Visual comparison derived directly from current algorithm execution"
          action={
            <div className="flex flex-wrap items-center gap-1 rounded-md border border-[#E8EBF0] bg-[#F1F3F6] p-0.5">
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
                  className={`rounded px-2 py-1 text-[11px] font-medium transition-colors ${
                    chartMetric === m.id
                      ? 'bg-[#FFFFFF] text-[#456FE8] shadow-xs'
                      : 'text-[#64748B] hover:text-[#252B36]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          }
        />

        <div className="mt-4 space-y-2">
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
                className={`block w-full rounded-md border px-3 py-2 text-left transition-colors ${
                  selected
                    ? 'border-[#456FE8]/45 bg-[#EDF2FF]/60'
                    : 'border-[#E8EBF0] bg-[#F7F8FA] hover:border-[#D9DEE7]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-[#252B36]">{mod.shortName}</span>
                  <span className="font-mono text-[11px] tabular-nums text-[#64748B]">
                    {val !== null ? val : meta.label}
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded bg-[#E8EBF0]">
                  {val !== null ? (
                    <div
                      className={`h-full rounded transition-[width] duration-200 ${
                        selected
                          ? 'bg-[#456FE8]'
                          : val < 0
                            ? 'bg-[#16A085]'
                            : 'bg-[#64748B]/75'
                      }`}
                      style={{ width: `${Math.min(100, widthPct)}%` }}
                    />
                  ) : (
                    <div
                      className={`h-full w-full ${
                        meta.tone === 'warning'
                          ? 'bg-[#D99A35]/25'
                          : 'bg-[#DC626B]/25'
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
              <tr className="border-b border-[#E8EBF0] bg-[#F7F8FA] text-[11px] font-medium text-[#64748B]">
                <th className="px-4 py-2.5">Algorithm</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Final path</th>
                <th className="px-4 py-2.5">Complexity</th>
                <th className="px-4 py-2.5 text-right">Total cost</th>
                <th className="px-4 py-2.5 text-right">Hops</th>
                <th className="px-4 py-2.5 text-right">Visited</th>
                <th className="px-4 py-2.5 text-right">Explored links</th>
                <th className="px-4 py-2.5 text-right">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8EBF0]">
              {results.map((r) => {
                const mod = ALGORITHM_MODULES[r.algorithm];
                const isInspected = r.algorithm === inspectAlgo;
                const statusMeta = getResultStatusMeta(r);
                const verification = verifySimulationResult(r, topo.nodes, topo.edges);
                return (
                  <tr
                    key={r.algorithm}
                    onClick={() => setInspectAlgo(r.algorithm)}
                    className={`cursor-pointer transition-colors ${
                      isInspected
                        ? 'border-l-2 border-l-[#456FE8] bg-[#EDF2FF]/50'
                        : 'hover:bg-[#F7F8FA]'
                    }`}
                  >
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-[#252B36]">
                        {mod.shortName}
                      </div>
                      <div className="text-[11px] text-[#64748B]">
                        {mod.category}
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      {statusMeta.tone === 'success' ? (
                        <span
                          title={verification.label}
                          className="inline-flex items-center gap-1.5 font-medium text-[#16A085]"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                          {statusMeta.label}
                        </span>
                      ) : statusMeta.tone === 'warning' ? (
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#A46B13]">
                          <AlertTriangle className="h-3.5 w-3.5 text-[#D99A35]" strokeWidth={1.5} />
                          {statusMeta.label}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#BE3B46]">
                          <XCircle className="h-3.5 w-3.5 text-[#DC626B]" strokeWidth={1.5} />
                          {statusMeta.label}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[#64748B]">
                      {r.path.length > 0
                        ? r.path.map(nodeLabel).join(' → ')
                        : (statusMeta.detail ?? '—')}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="font-mono text-[11px] text-[#252B36]">
                        {mod.timeComplexity}
                      </div>
                      <div className="font-mono text-[10px] text-[#64748B]">
                        Space {mod.spaceComplexity}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-medium tabular-nums text-[#456FE8]">
                      {r.status === 'found' ? r.totalCost : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#252B36]">
                      {r.status === 'found' ? r.hopCount : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#252B36]">
                      {r.visitedNodes.length}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#252B36]">
                      {r.exploredEdges.length}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#64748B]">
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
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <SurfacePanel className="p-3.5 lg:col-span-7">
          <div className="mb-2 flex items-center justify-between px-1 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-[#252B36]">
                Path preview: {ALGORITHM_MODULES[inspectAlgo].shortName}
              </span>
              <StatusBadge tone="neutral">
                {ALGORITHM_MODULES[inspectAlgo].spaceComplexity} space
              </StatusBadge>
            </div>
            <span
              className={`font-mono font-medium tabular-nums ${
                inspectedResult?.status === 'found'
                  ? 'text-[#456FE8]'
                  : inspectedMeta?.tone === 'warning'
                    ? 'text-[#A46B13]'
                    : 'text-[#BE3B46]'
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
                className={`mb-2 rounded-md border px-2.5 py-1.5 text-xs ${
                  inspectedMeta.tone === 'warning'
                    ? 'border-[#D99A35]/35 bg-[#FEF8EC] text-[#A46B13]'
                    : 'border-[#DC626B]/30 bg-[#FEF2F3] text-[#BE3B46]'
                }`}
              >
                {inspectedMeta.detail}
              </div>
            )}

          <NetworkCanvas
            nodes={topo.nodes}
            edges={topo.edges}
            sourceNodeId={sourceNodeId}
            destinationNodeId={destinationNodeId}
            highlightedPath={
              inspectedResult?.status === 'found' ? inspectedResult.path : []
            }
            visitedNodeIds={inspectedResult?.visitedNodes ?? []}
            className="h-[360px]"
          />
        </SurfacePanel>

        <SurfacePanel className="space-y-3 p-4 lg:col-span-5">
          <h2 className="text-xs font-semibold text-[#252B36]">
            Why routes differ
          </h2>
          <p className="text-xs leading-relaxed text-[#64748B]">
            Click any algorithm row or metric bar to inspect its selected path on the graph. Each family solves a different objective:
          </p>
          <div className="divide-y divide-[#E8EBF0] rounded-md border border-[#E8EBF0] bg-[#F7F8FA] text-xs">
            <div className="p-3">
              <div className="font-medium text-[#456FE8]">
                Lowest link cost (Dijkstra, Bellman-Ford, A*, Floyd-Warshall)
              </div>
              <p className="mt-1 text-[#64748B]">
                Minimizes total cumulative edge weight. Weighted algorithms take extra hops whenever smaller links cost less than a single direct link.
              </p>
            </div>
            <div className="p-3">
              <div className="font-medium text-[#16A085]">
                Fewest hops (BFS)
              </div>
              <p className="mt-1 text-[#64748B]">
                Ignores numeric weights and minimizes edge count, picking fewer hops even when those links carry higher latency or cost.
              </p>
            </div>
            <div className="p-3">
              <div className="font-medium text-[#252B36]">
                First path explored (DFS)
              </div>
              <p className="mt-1 text-[#64748B]">
                Traverses depth-first until reaching the destination. Useful for reachability checks rather than shortest cost or hop optimality.
              </p>
            </div>
          </div>
        </SurfacePanel>
      </div>
    </div>
  );
};
