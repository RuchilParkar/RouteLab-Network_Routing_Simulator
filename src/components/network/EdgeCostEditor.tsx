import React, { useState } from 'react';
import { Check, RotateCcw, X } from 'lucide-react';
import type { NetworkEdge } from '../../types/network';
import { validateEdgeWeightInput } from '../../utils/validation';

export interface EdgeCostEditorProps {
  edge: NetworkEdge;
  sourceLabel: string;
  destinationLabel: string;
  onApplyWeight: (edgeId: string, weight: number) => void;
  onClose?: () => void;
  compact?: boolean;
}

export const EdgeCostEditor: React.FC<EdgeCostEditorProps> = ({
  edge,
  sourceLabel,
  destinationLabel,
  onApplyWeight,
  onClose,
  compact = false,
}) => {
  const [draftWeight, setDraftWeight] = useState<string>(String(edge.weight));
  const [errorText, setErrorText] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [trackedEdge, setTrackedEdge] = useState<{
    id: string;
    weight: number;
    justApplied: number | null;
  }>({ id: edge.id, weight: edge.weight, justApplied: null });

  if (trackedEdge.id !== edge.id) {
    setTrackedEdge({ id: edge.id, weight: edge.weight, justApplied: null });
    setDraftWeight(String(edge.weight));
    setErrorText(null);
    setStatusNote(null);
  } else if (trackedEdge.weight !== edge.weight) {
    const wasLocalApply = trackedEdge.justApplied === edge.weight;
    setTrackedEdge({ id: edge.id, weight: edge.weight, justApplied: null });
    setDraftWeight(String(edge.weight));
    setErrorText(null);
    if (!wasLocalApply) {
      setStatusNote(null);
    }
  }

  const parsedCheck = validateEdgeWeightInput(draftWeight);
  const isDirty =
    draftWeight.trim() !== String(edge.weight) &&
    (!parsedCheck.valid || parsedCheck.value !== edge.weight);

  const handleStep = (delta: number) => {
    setErrorText(null);
    setStatusNote(null);
    const current = parsedCheck.valid && parsedCheck.value !== null
      ? parsedCheck.value
      : edge.weight;
    const next = Object.is(current + delta, -0) ? 0 : current + delta;
    setDraftWeight(String(next));
  };

  const handleApply = (e: React.FormEvent) => {
    e.preventDefault();
    const res = validateEdgeWeightInput(draftWeight);
    if (!res.valid || res.value === null) {
      setErrorText(res.error ?? 'Enter a valid finite number.');
      setStatusNote(null);
      return;
    }

    setErrorText(null);
    if (res.value === edge.weight) {
      setStatusNote('Weight is unchanged.');
      return;
    }

    setTrackedEdge({ id: edge.id, weight: edge.weight, justApplied: res.value });
    onApplyWeight(edge.id, res.value);
    setStatusNote(
      res.warning
        ? `Saved (${res.value}). ${res.warning}`
        : `Updated link weight to ${res.value}.`
    );
  };

  const handleCancel = () => {
    setDraftWeight(String(edge.weight));
    setErrorText(null);
    setStatusNote('Edit cancelled; weight unchanged.');
  };

  return (
    <div
      aria-label="Edge cost editor"
      className={`space-y-2.5 ${
        compact ? 'rounded-md border border-[#D9D9D2] bg-[#FFFFFF] p-3' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-[#202A35]">
          {compact ? 'Connection Cost Editor' : 'Link Properties'}
        </span>
        <div className="flex items-center gap-1.5">
          <span className="rounded border border-[#D9D9D2] bg-[#F3F2ED]/80 px-1.5 py-0.5 font-mono text-[10.5px] text-[#68717D]">
            {edge.id}
          </span>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close cost editor"
              className="text-[#68717D] transition-colors hover:text-[#202A35]"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
          )}
        </div>
      </div>

      {/* Endpoints & Current Cost Summary */}
      <div className="grid grid-cols-3 gap-2 rounded border border-[#D9D9D2] bg-[#F3F2ED]/65 px-2.5 py-2 text-[11px] tabular-nums">
        <div className="min-w-0">
          <div className="text-[#68717D]">Source</div>
          <div className="truncate font-medium text-[#202A35]" title={sourceLabel}>
            {sourceLabel}
          </div>
        </div>
        <div className="min-w-0">
          <div className="text-[#68717D]">Destination</div>
          <div
            className="truncate font-medium text-[#202A35]"
            title={destinationLabel}
          >
            {destinationLabel}
          </div>
        </div>
        <div className="min-w-0 text-right">
          <div className="text-[#68717D]">Current cost</div>
          <div className="font-mono font-semibold text-[#315BEA]">
            {edge.weight}
          </div>
        </div>
      </div>

      {/* Editable Cost Form */}
      <form onSubmit={handleApply} noValidate className="space-y-2">
        <div>
          <label
            htmlFor="edit-edge-weight"
            className="mb-1 flex items-center justify-between text-[11px] text-[#68717D]"
          >
            <span>Weight / Cost</span>
            <span className="font-mono text-[10.5px]">
              {edge.directed ? 'Directed (→)' : 'Undirected (↔)'}
            </span>
          </label>
          <div className="flex gap-1.5">
            <button
              type="button"
              aria-label="Decrease link weight"
              onClick={() => handleStep(-1)}
              className="h-8 w-8 shrink-0 rounded border border-[#D9D9D2] bg-[#F3F2ED]/65 font-mono text-sm text-[#202A35] transition-colors hover:bg-[#EAE9E3]"
            >
              −
            </button>
            <input
              id="edit-edge-weight"
              type="text"
              inputMode="decimal"
              value={draftWeight}
              aria-invalid={errorText ? true : undefined}
              onChange={(e) => {
                setDraftWeight(e.target.value);
                if (errorText) setErrorText(null);
                if (statusNote) setStatusNote(null);
              }}
              placeholder="Enter numeric cost"
              className={`h-8 min-w-0 flex-1 rounded border bg-[#FFFFFF] px-2.5 text-center font-mono text-xs tabular-nums text-[#202A35] transition-colors ${
                errorText
                  ? 'border-[#C84C45] bg-[#FBEFEE]/40'
                  : 'border-[#D9D9D2] focus:border-[#315BEA]'
              }`}
            />
            <button
              type="button"
              aria-label="Increase link weight"
              onClick={() => handleStep(1)}
              className="h-8 w-8 shrink-0 rounded border border-[#D9D9D2] bg-[#F3F2ED]/65 font-mono text-sm text-[#202A35] transition-colors hover:bg-[#EAE9E3]"
            >
              +
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="submit"
            className="inline-flex h-7 flex-1 items-center justify-center gap-1 rounded bg-[#315BEA] px-2.5 text-xs font-medium text-white transition-colors hover:bg-[#254AC9]"
          >
            <Check className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>Apply</span>
          </button>
          <button
            type="button"
            disabled={!isDirty && !errorText}
            onClick={handleCancel}
            className="inline-flex h-7 items-center justify-center gap-1 rounded border border-[#D9D9D2] bg-[#FFFFFF] px-2.5 text-xs font-medium text-[#68717D] transition-colors hover:bg-[#EAE9E3] hover:text-[#202A35] disabled:opacity-45"
          >
            <RotateCcw className="h-3 w-3" strokeWidth={1.5} />
            <span>Cancel</span>
          </button>
        </div>

        {errorText && (
          <div
            role="alert"
            className="rounded border border-[#C84C45]/35 bg-[#FBEFEE] px-2.5 py-1.5 text-[11px] text-[#C84C45]"
          >
            {errorText}
          </div>
        )}

        {statusNote && !errorText && (
          <div
            role="status"
            className={`rounded border px-2.5 py-1.5 text-[11px] ${
              statusNote.includes('Negative')
                ? 'border-[#E59A42]/35 bg-[#FDF6EC] text-[#9A5B13]'
                : statusNote.includes('cancelled') || statusNote.includes('unchanged')
                  ? 'border-[#D9D9D2] bg-[#F3F2ED]/65 text-[#68717D]'
                  : 'border-[#25845A]/30 bg-[#EDF7F2] text-[#25845A]'
            }`}
          >
            {statusNote}
          </div>
        )}
      </form>
    </div>
  );
};
