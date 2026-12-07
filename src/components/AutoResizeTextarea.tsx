"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  type KeyboardEvent,
  type TextareaHTMLAttributes,
} from "react";

export interface AutoResizeTextareaProps
  extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "rows"> {
  /** Altura mínima usada al autoajustar según el contenido (el usuario igual puede encogerlo hasta 34px). */
  autoMinHeight?: number;
  /** Variante compacta para campos cortos que antes eran input[type=text]. */
  compact?: boolean;
  /** Si es true, Enter (sin Shift) dispara onEnterSubmit en lugar de insertar salto de línea. */
  submitOnEnter?: boolean;
  onEnterSubmit?: () => void;
}

const BASE_CLASSES =
  "box-border block w-full max-w-full min-w-0 min-h-[34px] resize-y overflow-x-hidden overflow-y-auto break-words whitespace-pre-wrap rounded-lg border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600";

export function AutoResizeTextarea({
  autoMinHeight,
  compact = false,
  submitOnEnter = false,
  onEnterSubmit,
  className = "",
  value,
  onKeyDown,
  ...rest
}: AutoResizeTextareaProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const lastWidthRef = useRef<number | null>(null);
  const effectiveMinHeight = autoMinHeight ?? (compact ? 38 : 68);

  const adjustHeight = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const nextHeight = Math.max(effectiveMinHeight, el.scrollHeight + 2);
    el.style.height = `${nextHeight}px`;
  }, [effectiveMinHeight]);

  useLayoutEffect(() => {
    adjustHeight();
  }, [value, adjustHeight]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const nextWidth = Math.round(entry.contentRect.width);
        if (lastWidthRef.current === null) {
          lastWidthRef.current = nextWidth;
          return;
        }
        // Solo reajustamos si cambia el ANCHO del contenedor (ej. responsive/sidebar),
        // respetando cuando el usuario arrastra verticalmente para agrandar o encoger.
        if (Math.abs(nextWidth - lastWidthRef.current) > 1) {
          lastWidthRef.current = nextWidth;
          adjustHeight();
        }
      }
    });

    observer.observe(el);
    return () => observer.disconnect();
  }, [adjustHeight]);

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (submitOnEnter && event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      onEnterSubmit?.();
      return;
    }
    onKeyDown?.(event);
  };

  const sizeClasses = compact
    ? "px-3 py-1.5 text-sm leading-snug"
    : "px-3 py-2 text-sm leading-relaxed";

  return (
    <textarea
      ref={textareaRef}
      rows={1}
      value={value}
      onKeyDown={handleKeyDown}
      className={`${BASE_CLASSES} ${sizeClasses} ${className}`.trim()}
      {...rest}
    />
  );
}
