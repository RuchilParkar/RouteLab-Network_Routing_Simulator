import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Play, XCircle } from 'lucide-react';
import { runAlgorithm } from '../algorithms';
import { NetworkCanvas } from '../components/network/NetworkCanvas';
import { ALGORITHM_LIST, ALGORITHM_MODULES } from '../data/algorithmModules';
import { useRouteLabStore } from '../store/useRouteLabStore';
import type { AlgorithmId, SimulationResult } from '../types/network';
import { getResultStatusMeta } from '../utils/resultStatus';

export const AlgorithmComparison: React.FC = () => {
  const getActiveTopology = useRouteLabStore((s) => s.getActiveTopology);
  const sourceNodeId = useRouteLabStore((s) => s.sourceNodeId);
  const destinationNodeId = useRouteLabStore((s) => s.destinationNodeId);
  const setSourceNodeId = useRouteLabStore((s) => s.setSourceNodeId);
  const setDestinationNodeId = useRouteLabStore((s) => s.setDestinationNodeId);

  const topo = getActiveTopology();
  const [inspectAlgo, setInspectAlgo] = useState<AlgorithmId>('dijkstra');
  const [runCounter, setRunCounter] = useState<number>(0);

  const nodeLabel = (id: string) =>
    topo.nodes.find((n) => n.id === id)?.label ?? id;

  const results: SimulationResult[] = useMemo(() => {
    void runCounter;
    return ALGORITHM_LIST.map((mod) =>
      runAlgorithm(
        mod.id,
        topo.nodes,
        topo.edges,
        sourceNodeId,
        destinationNodeId
      )
    );
  }, [topo.nodes, topo.edges, sourceNodeId, destinationNodeId, runCounter]);

  const inspectedResult =
    results.find((r) => r.algorithm === inspectAlgo) ?? results[0];
  const inspectedMeta = inspectedResult
    ? getResultStatusMeta(inspectedResult)
    : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 rounded-md border border-[#354454] bg-[#171F29] p-4 lg:flex-row lg:items-center">
        <div>
          <h1 className="text-base font-semibold text-[#E8EDF3]">
            Algorithm comparison
          </h1>
          <p className="mt-0.5 text-xs text-[#A5B1BE]">
            Run all six algorithms on the active network and compare cost, hops, and nodes visited.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Source node"
            value={sourceNodeId}
            onChange={(e) => setSourceNodeId(e.target.value)}
            className="h-8 max-w-full rounded border border-[#354454] bg-[#10151B] px-2 text-xs text-[#E8EDF3]"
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
            className="h-8 max-w-full rounded border border-[#354454] bg-[#10151B] px-2 text-xs text-[#E8EDF3]"
          >
            {topo.nodes.map((n) => (
              <option key={n.id} value={n.id}>
                To: {n.label}
              </option>
            ))}
          </select>
          <button
            onClick={() => setRunCounter((c) => c + 1)}
            className="inline-flex h-8 items-center gap-1.5 rounded bg-[#64A6E8] px-3 text-xs font-medium text-[#0D1620] transition-colors hover:bg-[#7BB4ED]"
          >
            <Play className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Run all</span>
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-md border border-[#354454] bg-[#171F29]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#354454] bg-[#202B37] text-[11px] font-medium text-[#A5B1BE]">
                <th className="px-4 py-2.5">Algorithm</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Final path</th>
                <th className="px-4 py-2.5 text-right">Total cost</th>
                <th className="px-4 py-2.5 text-right">Hops</th>
                <th className="px-4 py-2.5 text-right">Visited</th>
                <th className="px-4 py-2.5 text-right">Explored links</th>
                <th className="px-4 py-2.5 text-right">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#354454]">
              {results.map((r) => {
                const mod = ALGORITHM_MODULES[r.algorithm];
                const isInspected = r.algorithm === inspectAlgo;
                const statusMeta = getResultStatusMeta(r);
                return (
                  <tr
                    key={r.algorithm}
                    onClick={() => setInspectAlgo(r.algorithm)}
                    className={`cursor-pointer transition-colors ${
                      isInspected
                        ? 'bg-[#202B37] border-l-2 border-l-[#64A6E8]'
                        : 'hover:bg-[#202B37]/60'
                    }`}
                  >
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-[#E8EDF3]">
                        {mod.shortName}
                      </div>
                      <div className="text-[11px] text-[#758496]">
                        {mod.category}
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      {statusMeta.tone === 'success' ? (
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#65BB91]">
                          <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                          {statusMeta.label}
                        </span>
                      ) : statusMeta.tone === 'warning' ? (
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#E7AC59]">
                          <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.5} />
                          {statusMeta.label}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#E36F75]">
                          <XCircle className="h-3.5 w-3.5" strokeWidth={1.5} />
                          {statusMeta.label}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[#A5B1BE]">
                      {r.path.length > 0
                        ? r.path.map(nodeLabel).join(' → ')
                        : (statusMeta.detail ?? '—')}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-medium tabular-nums text-[#64A6E8]">
                      {r.status === 'found' ? r.totalCost : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#E8EDF3]">
                      {r.status === 'found' ? r.hopCount : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#E8EDF3]">
                      {r.visitedNodes.length}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#E8EDF3]">
                      {r.exploredEdges.length}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#758496]">
                      {r.executionTimeMs.toFixed(2)} ms
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-md border border-[#354454] bg-[#171F29] p-3 lg:col-span-7">
          <div className="mb-2 flex items-center justify-between px-1 text-xs">
            <span className="font-medium text-[#E8EDF3]">
              Path preview: {ALGORITHM_MODULES[inspectAlgo].shortName}
            </span>
            <span
              className={`font-mono tabular-nums ${
                inspectedResult?.status === 'found'
                  ? 'text-[#758496]'
                  : inspectedMeta?.tone === 'warning'
                    ? 'text-[#E7AC59]'
                    : 'text-[#E36F75]'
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
                className={`mb-2 rounded border px-2.5 py-1.5 text-xs ${
                  inspectedMeta.tone === 'warning'
                    ? 'border-[#E7AC59]/50 bg-[#27231A] text-[#E7AC59]'
                    : 'border-[#E36F75]/50 bg-[#281A1E] text-[#E36F75]'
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
        </div>

        <div className="space-y-3 rounded-md border border-[#354454] bg-[#171F29] p-4 lg:col-span-5">
          <h2 className="text-xs font-semibold text-[#E8EDF3]">
            Why routes differ
          </h2>
          <p className="text-xs leading-relaxed text-[#A5B1BE]">
            Click any row in the table to view its route on the graph. Each algorithm solves for a different goal:
          </p>
          <div className="divide-y divide-[#354454] rounded border border-[#354454] bg-[#10151B] text-xs">
            <div className="p-3">
              <div className="font-medium text-[#64A6E8]">
                Lowest link cost (Dijkstra, Bellman-Ford, A*, Floyd-Warshall)
              </div>
              <p className="mt-1 text-[#A5B1BE]">
                Adds up edge weights. They will take extra hops if smaller links add up to a lower total cost than a direct link.
              </p>
            </div>
            <div className="p-3">
              <div className="font-medium text-[#39B8A5]">
                Fewest hops (BFS)
              </div>
              <p className="mt-1 text-[#A5B1BE]">
                Counts edges only and ignores weights, so it picks the shortest hop count even if the links cost more.
              </p>
            </div>
            <div className="p-3">
              <div className="font-medium text-[#E8EDF3]">
                First path found (DFS)
              </div>
              <p className="mt-1 text-[#A5B1BE]">
                Follows one branch down with a stack until it hits the target. It checks reachability, not shortest distance.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
