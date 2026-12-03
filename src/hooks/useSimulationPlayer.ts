import { useCallback, useEffect, useRef, useState } from 'react';
import { runAlgorithm, type AStarHeuristic } from '../algorithms';
import type { AlgorithmId, NetworkEdge, NetworkNode, SimulationResult } from '../types/network';

export interface UseSimulationPlayerOptions {
  nodes: NetworkNode[];
  edges: NetworkEdge[];
  sourceId: string;
  destinationId: string;
  algorithm: AlgorithmId;
  aStarHeuristic?: AStarHeuristic;
}

export function useSimulationPlayer({
  nodes,
  edges,
  sourceId,
  destinationId,
  algorithm,
  aStarHeuristic = 'euclidean',
}: UseSimulationPlayerOptions) {
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [stepIndex, setStepIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [speedMs, setSpeedMs] = useState<number>(650);

  // Packet journey state
  const [packetHopIndex, setPacketHopIndex] = useState<number | null>(null);
  const [isPacketPlaying, setIsPacketPlaying] = useState<boolean>(false);

  const timerRef = useRef<number | null>(null);
  const packetTimerRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (packetTimerRef.current !== null) {
      window.clearTimeout(packetTimerRef.current);
      packetTimerRef.current = null;
    }
  }, []);

  const reset = useCallback(() => {
    clearTimers();
    setIsPlaying(false);
    setIsPacketPlaying(false);
    setPacketHopIndex(null);
    setStepIndex(0);
    setResult(null);
  }, [clearTimers]);

  const computeAndStart = useCallback(
    (
      autoPlay = true,
      override?: { nodes?: NetworkNode[]; edges?: NetworkEdge[] }
    ) => {
      clearTimers();
      setIsPacketPlaying(false);
      setPacketHopIndex(null);
      const res = runAlgorithm(
        algorithm,
        override?.nodes ?? nodes,
        override?.edges ?? edges,
        sourceId,
        destinationId,
        { aStarHeuristic }
      );
      setResult(res);
      setStepIndex(0);
      setIsPlaying(autoPlay && res.executionSteps.length > 1);
      return res;
    },
    [algorithm, nodes, edges, sourceId, destinationId, aStarHeuristic, clearTimers]
  );

  const pause = useCallback(() => {
    setIsPlaying(false);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const resume = useCallback(() => {
    if (!result) {
      computeAndStart(true);
      return;
    }
    if (stepIndex < result.executionSteps.length - 1) {
      setIsPlaying(true);
    }
  }, [result, stepIndex, computeAndStart]);

  const stepForward = useCallback(() => {
    pause();
    setIsPacketPlaying(false);
    setPacketHopIndex(null);
    if (!result) {
      const res = computeAndStart(false);
      if (res.executionSteps.length > 1) {
        setStepIndex(1);
      }
      return;
    }
    setStepIndex((prev) =>
      Math.min(prev + 1, Math.max(0, result.executionSteps.length - 1))
    );
  }, [pause, result, computeAndStart]);

  const stepBackward = useCallback(() => {
    pause();
    setIsPacketPlaying(false);
    setPacketHopIndex(null);
    setStepIndex((prev) => Math.max(0, prev - 1));
  }, [pause]);

  const jumpToStep = useCallback(
    (idx: number) => {
      pause();
      setIsPacketPlaying(false);
      setPacketHopIndex(null);
      if (!result) return;
      setStepIndex(
        Math.max(0, Math.min(idx, result.executionSteps.length - 1))
      );
    },
    [pause, result]
  );

  // Playback effect for algorithm steps
  useEffect(() => {
    if (!isPlaying || !result) return;
    const total = result.executionSteps.length;
    if (stepIndex >= total - 1) return;

    timerRef.current = window.setTimeout(() => {
      const next = stepIndex + 1;
      setStepIndex(next);
      if (next >= total - 1) {
        setIsPlaying(false);
      }
    }, speedMs);

    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, [isPlaying, result, stepIndex, speedMs]);

  // Packet journey controls
  const startPacketJourney = useCallback(() => {
    let activeRes = result;
    if (!activeRes) {
      activeRes = computeAndStart(false);
    }
    if (activeRes.status !== 'found' || activeRes.path.length === 0) return;

    // Jump to final algorithm step so path is visible
    setStepIndex(Math.max(0, activeRes.executionSteps.length - 1));
    setIsPlaying(false);
    setPacketHopIndex(0);
    setIsPacketPlaying(activeRes.path.length > 1);
  }, [result, computeAndStart]);

  const stopPacketJourney = useCallback(() => {
    setIsPacketPlaying(false);
    setPacketHopIndex(null);
    if (packetTimerRef.current !== null) {
      window.clearTimeout(packetTimerRef.current);
      packetTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!isPacketPlaying || !result || packetHopIndex === null) return;
    if (packetHopIndex >= result.path.length - 1) return;

    packetTimerRef.current = window.setTimeout(() => {
      const next = packetHopIndex + 1;
      setPacketHopIndex(next);
      if (next >= result.path.length - 1) {
        setIsPacketPlaying(false);
      }
    }, Math.max(350, speedMs));

    return () => {
      if (packetTimerRef.current !== null) {
        window.clearTimeout(packetTimerRef.current);
      }
    };
  }, [isPacketPlaying, result, packetHopIndex, speedMs]);

  // Cleanup on unmount
  useEffect(() => () => clearTimers(), [clearTimers]);

  const currentStep =
    result && result.executionSteps.length > 0
      ? result.executionSteps[Math.min(stepIndex, result.executionSteps.length - 1)]
      : null;

  const isCompleted =
    !!result &&
    (result.executionSteps.length === 0 ||
      stepIndex >= result.executionSteps.length - 1);

  const packetNodeId =
    result && packetHopIndex !== null && result.path[packetHopIndex]
      ? result.path[packetHopIndex]
      : null;

  return {
    result,
    currentStep,
    stepIndex,
    totalSteps: result?.executionSteps.length ?? 0,
    isPlaying,
    isCompleted,
    speedMs,
    setSpeedMs,
    computeAndStart,
    pause,
    resume,
    stepForward,
    stepBackward,
    jumpToStep,
    reset,
    // Packet journey
    packetHopIndex,
    packetNodeId,
    isPacketPlaying,
    startPacketJourney,
    stopPacketJourney,
  };
}
