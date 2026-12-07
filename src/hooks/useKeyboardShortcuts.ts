import { useEffect } from 'react';

export function isEditableElement(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as HTMLElement;
  const tag = el.tagName?.toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (el.isContentEditable) return true;
  if (typeof el.closest === 'function') {
    if (el.closest('input, textarea, select, [contenteditable="true"]')) return true;
  }
  return false;
}

export interface ShortcutBinding {
  key: string;
  ctrlOrMeta?: boolean;
  shift?: boolean;
  handler: (event: KeyboardEvent) => void;
  allowInInput?: boolean;
}

/** Registers window keyboard shortcuts while ignoring events inside form inputs unless explicitly permitted. */
export function useKeyboardShortcuts(
  bindings: ShortcutBinding[],
  enabled = true
) {
  useEffect(() => {
    if (!enabled) return;

    const onKeyDown = (event: KeyboardEvent) => {
      const editable = isEditableElement(event.target);

      for (const binding of bindings) {
        if (editable && !binding.allowInInput) continue;

        const keyMatch = event.key.toLowerCase() === binding.key.toLowerCase();
        if (!keyMatch) continue;

        const wantsModifier = Boolean(binding.ctrlOrMeta);
        const hasModifier = event.ctrlKey || event.metaKey;
        if (wantsModifier !== hasModifier) continue;

        if (binding.shift !== undefined && event.shiftKey !== binding.shift) {
          continue;
        }

        event.preventDefault();
        binding.handler(event);
        return;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [bindings, enabled]);
}
