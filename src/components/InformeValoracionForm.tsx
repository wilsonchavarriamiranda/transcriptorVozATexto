"use client";

import { Plus, X } from "lucide-react";
import { useState } from "react";
import type { InformeValoracion } from "@/lib/schemas/clinical-record";

interface InformeValoracionFormProps {
  value: InformeValoracion;
  onChange: (updated: InformeValoracion) => void;
}

const textareaClass =
  "mt-1 w-full min-h-[92px] resize-y rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600";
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
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
      <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">
        {title} ({items.length})
      </h4>

      <div className="mt-2.5 flex gap-2">
        <input
          type="text"
          value={draftItem}
          onChange={(e) => setDraftItem(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addItem();
            }
          }}
          placeholder={placeholder}
          className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
        />
        <button
          type="button"
          onClick={addItem}
          className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800"
        >
          <Plus className="h-3.5 w-3.5" />
          Añadir
        </button>
      </div>

      {items.length === 0 ? (
        <p className="mt-2.5 text-xs text-slate-500">
          Sin elementos registrados (lista vacía []).
        </p>
      ) : (
        <ul className="mt-3 space-y-1.5">
          {items.map((item, idx) => (
            <li
              key={`${idx}-${item}`}
              className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-xs ${accentClass}`}
            >
              <input
                type="text"
                value={item}
                onChange={(e) => {
                  const next = [...items];
                  next[idx] = e.target.value;
                  onChange(next);
                }}
                className="flex-1 bg-transparent text-slate-900 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => onChange(items.filter((_, i) => i !== idx))}
                className="text-slate-400 hover:text-rose-600"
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
}: InformeValoracionFormProps) {
  return (
    <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-5">
      <h3 className="border-b border-slate-100 pb-2 text-sm font-bold uppercase tracking-wide text-teal-800">
        Sección 2 — Borrador de Informe de Valoración
      </h3>

      <div>
        <label className={labelClass}>
          Historia de vida (datos relevantes de infancia – adolescencia – adultez)
        </label>
        <textarea
          value={value.historiaVida}
          onChange={(e) => onChange({ ...value, historiaVida: e.target.value })}
          className={`${textareaClass} min-h-[120px]`}
        />
      </div>

      <div>
        <label className={labelClass}>Historia de consumo</label>
        <textarea
          value={value.historiaConsumo}
          onChange={(e) =>
            onChange({ ...value, historiaConsumo: e.target.value })
          }
          className={textareaClass}
        />
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
        <p className="text-xs font-bold uppercase tracking-wide text-slate-700">
          Patrones de consumo
        </p>
        <div className="mt-3 grid gap-4 sm:grid-cols-3">
          <div>
            <label className={labelClass}>Inicio</label>
            <textarea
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
              className={textareaClass}
            />
          </div>
          <div>
            <label className={labelClass}>Actual</label>
            <textarea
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
              className={textareaClass}
            />
          </div>
          <div>
            <label className={labelClass}>Reacción</label>
            <textarea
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
              className={textareaClass}
            />
          </div>
        </div>
      </div>

      <div>
        <label className={labelClass}>Actitud general – Examen mental</label>
        <textarea
          value={value.actitudGeneralExamenMental}
          onChange={(e) =>
            onChange({ ...value, actitudGeneralExamenMental: e.target.value })
          }
          className={`${textareaClass} min-h-[110px]`}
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

      <div>
        <label className={labelClass}>Impresión diagnóstica</label>
        <textarea
          value={value.impresionDiagnostica}
          onChange={(e) =>
            onChange({ ...value, impresionDiagnostica: e.target.value })
          }
          className={`${textareaClass} min-h-[110px]`}
        />
      </div>

      <div>
        <label className={labelClass}>Impresión motivacional</label>
        <textarea
          value={value.impresionMotivacional}
          onChange={(e) =>
            onChange({ ...value, impresionMotivacional: e.target.value })
          }
          className={`${textareaClass} min-h-[110px]`}
        />
      </div>
    </div>
  );
}
