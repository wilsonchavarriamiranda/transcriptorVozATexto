"use client";

import { Loader2, Plus, Sparkles, X } from "lucide-react";
import { useState } from "react";
import type { InformeValoracion } from "@/lib/schemas/clinical-record";
import { AutoResizeTextarea } from "./AutoResizeTextarea";

interface InformeValoracionFormProps {
  value: InformeValoracion;
  onChange: (updated: InformeValoracion) => void;
  onSynthesizeWithAI?: () => void;
  isSynthesizing?: boolean;
}

const labelClass = "block text-xs font-semibold text-slate-700";

function EditableStringList({
  title,
  items,
  placeholder,
  accentClass,
  onChange,
}: {
  title: string;
  items: string[];
  placeholder: string;
  accentClass: string;
  onChange: (next: string[]) => void;
}) {
  const [draftItem, setDraftItem] = useState("");

  const addItem = () => {
    const trimmed = draftItem.trim();
    if (!trimmed) return;
    onChange([...items, trimmed]);
    setDraftItem("");
  };

  return (
    <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
      <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">
        {title} ({items.length})
      </h4>

      <div className="mt-2.5 flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <AutoResizeTextarea
            compact
            autoMinHeight={34}
            submitOnEnter
            onEnterSubmit={addItem}
            value={draftItem}
            onChange={(e) => setDraftItem(e.target.value)}
            placeholder={placeholder}
            className="text-xs"
          />
        </div>
        <button
          type="button"
          onClick={addItem}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-teal-700 px-3 py-2 text-xs font-medium text-white hover:bg-teal-800"
        >
          <Plus className="h-3.5 w-3.5" />
          Añadir
        </button>
      </div>

      {items.length === 0 ? (
        <p className="mt-2.5 text-xs text-slate-500">
          Sin elementos registrados.
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {items.map((item, idx) => (
            <li
              key={idx}
              className={`flex items-start gap-2 rounded-lg border p-2 text-xs ${accentClass}`}
            >
              <div className="min-w-0 flex-1">
                <AutoResizeTextarea
                  compact
                  autoMinHeight={34}
                  value={item}
                  onChange={(e) => {
                    const next = [...items];
                    next[idx] = e.target.value;
                    onChange(next);
                  }}
                  className="border-transparent bg-transparent px-1.5 py-1 text-xs focus:border-teal-600 focus:bg-white"
                />
              </div>
              <button
                type="button"
                onClick={() => onChange(items.filter((_, i) => i !== idx))}
                className="mt-1 shrink-0 text-slate-400 hover:text-rose-600"
                title="Quitar elemento"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function InformeValoracionForm({
  value,
  onChange,
  onSynthesizeWithAI,
  isSynthesizing = false,
}: InformeValoracionFormProps) {
  return (
    <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-col gap-3 border-b border-slate-100 pb-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-sm font-bold uppercase tracking-wide text-teal-800">
            Sección 2 — Informe de Valoración (Historia de vida y consumo)
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Prellenado e interpretado por la IA a partir de la conversación y la
            valoración inicial. Revisa y ajusta libremente cada apartado.
          </p>
        </div>

        {onSynthesizeWithAI && (
          <button
            type="button"
            disabled={isSynthesizing}
            onClick={onSynthesizeWithAI}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-teal-300 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-900 transition hover:bg-teal-100 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSynthesizing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5 text-teal-700" />
            )}
            {isSynthesizing
              ? "Interpretando con IA..."
              : "Interpretar / llenar con IA"}
          </button>
        )}
      </div>

      <div className="min-w-0">
        <label className={labelClass}>
          Historia de vida (datos relevantes de infancia – adolescencia –
          adultez)
        </label>
        <AutoResizeTextarea
          autoMinHeight={104}
          value={value.historiaVida}
          onChange={(e) => onChange({ ...value, historiaVida: e.target.value })}
          className="mt-1"
        />
      </div>

      <div className="min-w-0">
        <label className={labelClass}>Historia de consumo</label>
        <AutoResizeTextarea
          autoMinHeight={96}
          value={value.historiaConsumo}
          onChange={(e) =>
            onChange({ ...value, historiaConsumo: e.target.value })
          }
          className="mt-1"
        />
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
        <p className="text-xs font-bold uppercase tracking-wide text-slate-700">
          Patrones de consumo
        </p>
        <div className="mt-3 grid gap-4 sm:grid-cols-3">
          <div className="min-w-0">
            <label className={labelClass}>Inicio</label>
            <AutoResizeTextarea
              autoMinHeight={84}
              value={value.patronesConsumo.inicio}
              onChange={(e) =>
                onChange({
                  ...value,
                  patronesConsumo: {
                    ...value.patronesConsumo,
                    inicio: e.target.value,
                  },
                })
              }
              className="mt-1"
            />
          </div>
          <div className="min-w-0">
            <label className={labelClass}>Actual</label>
            <AutoResizeTextarea
              autoMinHeight={84}
              value={value.patronesConsumo.actual}
              onChange={(e) =>
                onChange({
                  ...value,
                  patronesConsumo: {
                    ...value.patronesConsumo,
                    actual: e.target.value,
                  },
                })
              }
              className="mt-1"
            />
          </div>
          <div className="min-w-0">
            <label className={labelClass}>Reacción</label>
            <AutoResizeTextarea
              autoMinHeight={84}
              value={value.patronesConsumo.reaccion}
              onChange={(e) =>
                onChange({
                  ...value,
                  patronesConsumo: {
                    ...value.patronesConsumo,
                    reaccion: e.target.value,
                  },
                })
              }
              className="mt-1"
            />
          </div>
        </div>
      </div>

      <div className="min-w-0">
        <label className={labelClass}>Actitud general – Examen mental</label>
        <AutoResizeTextarea
          autoMinHeight={96}
          value={value.actitudGeneralExamenMental}
          onChange={(e) =>
            onChange({ ...value, actitudGeneralExamenMental: e.target.value })
          }
          className="mt-1"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <EditableStringList
          title="Factores de riesgo"
          items={value.factoresRiesgo}
          placeholder="Ej. Entorno de consumo, manejo emocional..."
          accentClass="border-rose-200 bg-white"
          onChange={(next) => onChange({ ...value, factoresRiesgo: next })}
        />
        <EditableStringList
          title="Factores protectores"
          items={value.factoresProtectores}
          placeholder="Ej. Red familiar de apoyo, receptividad..."
          accentClass="border-emerald-200 bg-white"
          onChange={(next) => onChange({ ...value, factoresProtectores: next })}
        />
      </div>

      <div className="min-w-0">
        <label className={labelClass}>Impresión diagnóstica</label>
        <AutoResizeTextarea
          autoMinHeight={96}
          value={value.impresionDiagnostica}
          onChange={(e) =>
            onChange({ ...value, impresionDiagnostica: e.target.value })
          }
          className="mt-1"
        />
      </div>

      <div className="min-w-0">
        <label className={labelClass}>Impresión motivacional</label>
        <AutoResizeTextarea
          autoMinHeight={96}
          value={value.impresionMotivacional}
          onChange={(e) =>
            onChange({ ...value, impresionMotivacional: e.target.value })
          }
          className="mt-1"
        />
      </div>
    </div>
  );
}
