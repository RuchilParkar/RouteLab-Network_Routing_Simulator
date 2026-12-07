import { useCallback, useEffect, useRef, useState } from 'react';
import { runAlgorithm, type AStarHeuristic } from '../algorithms';
import type { AlgorithmId, NetworkEdge, NetworkNode, SimulationResult } from '../types/network';
import { loadSessionState, saveSessionState } from '../utils/storage';

export interface UseSimulationPlayerOptions {
  nodes: NetworkNode[];
  edges: NetworkEdge[];
  sourceId: string;
  destinationId: string;
  algorithm: AlgorithmId;
  aStarHeuristic?: AStarHeuristic;
  persistSession?: boolean;
}

export function useSimulationPlayer({
  nodes,
  edges,
  sourceId,
  destinationId,
  algorithm,
  aStarHeuristic = 'euclidean',
  persistSession = false,
}: UseSimulationPlayerOptions) {
  const initialSession = persistSession ? loadSessionState() : null;

  const [result, setResult] = useState<SimulationResult | null>(() => {
    if (!initialSession?.hasActiveSimulation) return null;
    if (!sourceId || !destinationId || nodes.length === 0) return null;
    return runAlgorithm(algorithm, nodes, edges, sourceId, destinationId, {
      aStarHeuristic,
    });
  });

  const [stepIndex, setStepIndex] = useState<number>(() => {
    if (!initialSession?.hasActiveSimulation || !result) return 0;
    const maxIdx = Math.max(0, result.executionSteps.length - 1);
    return Math.max(0, Math.min(initialSession.stepIndex, maxIdx));
  });

  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [speedMs, setSpeedMsState] = useState<number>(
    initialSession ? initialSession.speedMs : 650
  );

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

  const setSpeedMs = useCallback(
    (nextSpeed: number) => {
      setSpeedMsState(nextSpeed);
      if (persistSession) {
        saveSessionState({ speedMs: nextSpeed });
      }
      if (nextSpeed === 0 && result && isPlaying) {
        clearTimers();
        const finalIdx = Math.max(0, result.executionSteps.length - 1);
        setStepIndex(finalIdx);
        setIsPlaying(false);
        if (persistSession) {
          saveSessionState({ stepIndex: finalIdx, hasActiveSimulation: true });
        }
      }
    },
    [persistSession, result, isPlaying, clearTimers]
  );

  const reset = useCallback(() => {
    clearTimers();
    setIsPlaying(false);
    setIsPacketPlaying(false);
    setPacketHopIndex(null);
    setStepIndex(0);
    setResult(null);
    if (persistSession) {
      saveSessionState({ stepIndex: 0, hasActiveSimulation: false });
    }
  }, [clearTimers, persistSession]);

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

      const finalIdx = Math.max(0, res.executionSteps.length - 1);
      if (autoPlay && speedMs === 0) {
        // Instant mode completes immediately to final step
        setStepIndex(finalIdx);
        setIsPlaying(false);
        if (persistSession) {
          saveSessionState({ stepIndex: finalIdx, hasActiveSimulation: true });
        }
      } else {
        setStepIndex(0);
        setIsPlaying(autoPlay && res.executionSteps.length > 1);
        if (persistSession) {
          saveSessionState({ stepIndex: 0, hasActiveSimulation: true });
        }
      }
      return res;
    },
    [
      algorithm,
      nodes,
      edges,
      sourceId,
      destinationId,
      aStarHeuristic,
      speedMs,
      persistSession,
      clearTimers,
    ]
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
    const finalIdx = Math.max(0, result.executionSteps.length - 1);
    if (speedMs === 0) {
      setStepIndex(finalIdx);
      setIsPlaying(false);
      if (persistSession) saveSessionState({ stepIndex: finalIdx });
      return;
    }
    if (stepIndex < finalIdx) {
      setIsPlaying(true);
    }
  }, [result, stepIndex, speedMs, persistSession, computeAndStart]);

  const stepForward = useCallback(() => {
    pause();
    setIsPacketPlaying(false);
    setPacketHopIndex(null);
    if (!result) {
      const res = computeAndStart(false);
      if (res.executionSteps.length > 1) {
        setStepIndex(1);
        if (persistSession) saveSessionState({ stepIndex: 1, hasActiveSimulation: true });
      }
      return;
    }
    setStepIndex((prev) => {
      const next = Math.min(prev + 1, Math.max(0, result.executionSteps.length - 1));
      if (persistSession) saveSessionState({ stepIndex: next, hasActiveSimulation: true });
      return next;
    });
  }, [pause, result, persistSession, computeAndStart]);

  const stepBackward = useCallback(() => {
    pause();
    setIsPacketPlaying(false);
    setPacketHopIndex(null);
    setStepIndex((prev) => {
      const next = Math.max(0, prev - 1);
      if (persistSession) saveSessionState({ stepIndex: next });
      return next;
    });
  }, [pause, persistSession]);

  const jumpToStep = useCallback(
    (idx: number) => {
      pause();
      setIsPacketPlaying(false);
      setPacketHopIndex(null);
      if (!result) return;
      const clamped = Math.max(0, Math.min(idx, result.executionSteps.length - 1));
      setStepIndex(clamped);
      if (persistSession) saveSessionState({ stepIndex: clamped });
    },
    [pause, result, persistSession]
  );

  // Playback effect for algorithm steps
  useEffect(() => {
    if (!isPlaying || !result) return;
    const total = result.executionSteps.length;
    if (stepIndex >= total - 1) return;

    if (speedMs <= 0) {
      const finalIdx = Math.max(0, total - 1);
      setStepIndex(finalIdx);
      setIsPlaying(false);
      if (persistSession) saveSessionState({ stepIndex: finalIdx });
      return;
    }

    timerRef.current = window.setTimeout(() => {
      const next = stepIndex + 1;
      setStepIndex(next);
      if (persistSession) saveSessionState({ stepIndex: next });
      if (next >= total - 1) {
        setIsPlaying(false);
      }
    }, speedMs);

    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, [isPlaying, result, stepIndex, speedMs, persistSession]);

  // Packet journey controls
  const startPacketJourney = useCallback(() => {
    let activeRes = result;
    if (!activeRes) {
      activeRes = computeAndStart(false);
    }
    if (activeRes.status !== 'found' || activeRes.path.length === 0) return;

    const finalIdx = Math.max(0, activeRes.executionSteps.length - 1);
    setStepIndex(finalIdx);
    setIsPlaying(false);
    if (persistSession) saveSessionState({ stepIndex: finalIdx, hasActiveSimulation: true });

    if (speedMs === 0) {
      setPacketHopIndex(activeRes.path.length - 1);
      setIsPacketPlaying(false);
      return;
    }

    setPacketHopIndex(0);
    setIsPacketPlaying(activeRes.path.length > 1);
  }, [result, speedMs, persistSession, computeAndStart]);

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
    }, Math.max(180, speedMs));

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
