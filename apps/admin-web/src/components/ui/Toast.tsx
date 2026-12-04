'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export type ToastVariant = 'success' | 'error' | 'info';

export interface ToastItem {
  id: string;
  message: string;
  variant: ToastVariant;
  durationMs: number;
}

type Listener = (item: ToastItem) => void;
const listeners = new Set<Listener>();

function emitToast(message: string, variant: ToastVariant, durationMs = 4500) {
  const item: ToastItem = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    message,
    variant,
    durationMs,
  };
  listeners.forEach((fn) => fn(item));
}

export const toast = {
  success: (message: string, durationMs = 4500) => emitToast(message, 'success', durationMs),
  error: (message: string, durationMs = 5500) => emitToast(message, 'error', durationMs),
  info: (message: string, durationMs = 4500) => emitToast(message, 'info', durationMs),
};

function ToastCard({
  item,
  onClose,
}: {
  item: ToastItem;
  onClose: (id: string) => void;
}) {
  const [remainingMs, setRemainingMs] = useState(item.durationMs);
  const lastTickRef = useRef<number>(Date.now());

  useEffect(() => {
    lastTickRef.current = Date.now();
    const interval = setInterval(() => {
      const now = Date.now();
      const delta = now - lastTickRef.current;
      lastTickRef.current = now;
      setRemainingMs((prev) => {
        const next = prev - delta;
        if (next <= 0) {
          clearInterval(interval);
          return 0;
        }
        return next;
      });
    }, 50);
    return () => clearInterval(interval);
  }, [item.id]);

  useEffect(() => {
    if (remainingMs <= 0) {
      onClose(item.id);
    }
  }, [remainingMs, item.id, onClose]);

  const pct = Math.max(0, Math.min(100, (remainingMs / item.durationMs) * 100));

  const styles =
    item.variant === 'success'
      ? {
          border: 'border-emerald-300',
          icon: <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" strokeWidth={2} />,
          bar: 'bg-emerald-600',
        }
      : item.variant === 'error'
        ? {
            border: 'border-red-300',
            icon: <AlertCircle className="w-4 h-4 text-red-600 shrink-0" strokeWidth={2} />,
            bar: 'bg-red-600',
          }
        : {
            border: 'border-academic-accent/60',
            icon: <Info className="w-4 h-4 text-academic-primary shrink-0" strokeWidth={2} />,
            bar: 'bg-academic-primary',
          };

  return (
    <div
      className={`pointer-events-auto w-[340px] sm:w-[420px] max-w-[calc(100vw-2rem)] bg-academic-surface border ${styles.border} rounded-[6px] shadow-lg overflow-hidden transition-all`}
      role="status"
    >
      <div className="px-3.5 py-2.5 flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          {styles.icon}
          <p className="text-[12px] font-medium text-academic-text leading-snug break-words">
            {item.message}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onClose(item.id)}
          className="p-0.5 rounded-[3px] text-academic-muted hover:text-academic-text hover:bg-academic-bg transition-colors shrink-0"
          aria-label="Dismiss notification"
        >
          <X className="w-3.5 h-3.5" strokeWidth={1.75} />
        </button>
      </div>

      {/* Countdown progress bar */}
      <div className="h-[3px] w-full bg-academic-bg">
        <div
          className={`h-full ${styles.bar} transition-[width] duration-75 ease-linear`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function ToastViewport() {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    const handler: Listener = (item) => {
      setItems((prev) => [...prev.slice(-3), item]);
    };
    listeners.add(handler);
    return () => {
      listeners.delete(handler);
    };
  }, []);

  const remove = useCallback((id: string) => {
    setItems((prev) => prev.filter((t) => t.id !== id));
  }, []);

  if (items.length === 0) return null;

  return (
    <div className="pointer-events-none fixed bottom-5 left-1/2 -translate-x-1/2 z-[120] flex flex-col items-center gap-2">
      {items.map((item) => (
        <ToastCard key={item.id} item={item} onClose={remove} />
      ))}
    </div>
  );
}
