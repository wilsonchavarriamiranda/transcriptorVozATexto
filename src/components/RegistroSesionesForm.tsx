"use client";

import { Plus, Trash2, X } from "lucide-react";
import { useState } from "react";
import { createEmptySesionIndividualEntry } from "@/lib/schemas/defaults";
import type {
  RegistroSesionesIndividuales,
  SesionIndividualEntry,
} from "@/lib/schemas/clinical-record";

interface RegistroSesionesFormProps {
  value: RegistroSesionesIndividuales;
  onChange: (updated: RegistroSesionesIndividuales) => void;
}

const inputClass =
  "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600";
const textareaClass = `${inputClass} min-h-[84px] resize-y`;
const labelClass = "block text-xs font-semibold text-slate-700";

export function RegistroSesionesForm({
  value,
  onChange,
}: RegistroSesionesFormProps) {
  const [newRec, setNewRec] = useState("");

  const updateSession = (
    idx: number,
    patch: Partial<SesionIndividualEntry>
  ) => {
    const next = value.sesiones.map((s, i) =>
      i === idx ? { ...s, ...patch } : s
    );
    onChange({ ...value, sesiones: next });
  };

  const addSession = () => {
    const nextEntry = createEmptySesionIndividualEntry();
    nextEntry.numeroSesion = String(value.sesiones.length + 1);
    onChange({ ...value, sesiones: [...value.sesiones, nextEntry] });
  };

  const removeSession = (idx: number) => {
    if (value.sesiones.length <= 1) return;
    onChange({
      ...value,
      sesiones: value.sesiones.filter((_, i) => i !== idx),
    });
  };

  const addGeneralRec = () => {
    const trimmed = newRec.trim();
    if (!trimmed) return;
    onChange({
      ...value,
      recomendacionesGenerales: [...value.recomendacionesGenerales, trimmed],
    });
    setNewRec("");
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold uppercase tracking-wide text-teal-800">
          Sección 3 — Registro de Sesiones Individuales
        </h3>
        <button
          type="button"
          onClick={addSession}
          className="inline-flex items-center gap-1.5 rounded-lg border border-teal-300 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-900 hover:bg-teal-100"
        >
          <Plus className="h-3.5 w-3.5" />
          Añadir sesión
        </button>
      </div>

      {value.sesiones.map((session, idx) => (
        <section
          key={idx}
          className="rounded-xl border border-slate-200 bg-white p-5"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
            <span className="text-xs font-bold uppercase text-slate-600">
              Entrada de sesión #{idx + 1}
            </span>
            {value.sesiones.length > 1 && (
              <button
                type="button"
                onClick={() => removeSession(idx)}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Eliminar
              </button>
            )}
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-12">
            <div className="sm:col-span-3">
              <label className={labelClass}>N° de Sesión</label>
              <input
                type="text"
                placeholder="Ej. 1"
                value={session.numeroSesion ?? ""}
                onChange={(e) =>
                  updateSession(idx, {
                    numeroSesion: e.target.value.trim() ? e.target.value : null,
                  })
                }
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-3">
              <label className={labelClass}>Fecha</label>
              <input
                type="text"
                placeholder="DD-MM-AA"
                value={session.fecha ?? ""}
                onChange={(e) =>
                  updateSession(idx, {
                    fecha: e.target.value.trim() ? e.target.value : null,
                  })
                }
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-6">
              <label className={labelClass}>Temas trabajados</label>
              <input
                type="text"
                value={session.temasTrabajados}
                onChange={(e) =>
                  updateSession(idx, { temasTrabajados: e.target.value })
                }
                className={inputClass}
              />
            </div>
          </div>

          <div className="mt-4 space-y-4">
            <div>
              <label className={labelClass}>Observaciones</label>
              <textarea
                value={session.observaciones}
                onChange={(e) =>
                  updateSession(idx, { observaciones: e.target.value })
                }
                className={textareaClass}
              />
            </div>
            <div>
              <label className={labelClass}>Recomendaciones de la sesión</label>
              <textarea
                value={session.recomendaciones}
                onChange={(e) =>
                  updateSession(idx, { recomendaciones: e.target.value })
                }
                className={textareaClass}
              />
            </div>
          </div>
        </section>
      ))}

      {/* Evolución y recomendaciones generales */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div>
          <label className={labelClass}>
            Evolución obtenida durante el proceso
          </label>
          <textarea
            value={value.evolucionProceso}
            onChange={(e) =>
              onChange({ ...value, evolucionProceso: e.target.value })
            }
            className={`${textareaClass} min-h-[100px]`}
          />
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">
            Recomendaciones generales ({value.recomendacionesGenerales.length})
          </h4>
          <div className="mt-2.5 flex gap-2">
            <input
              type="text"
              value={newRec}
              onChange={(e) => setNewRec(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addGeneralRec();
                }
              }}
              placeholder="Ej. Asistir a reuniones de apoyo, continuar psicoterapia..."
              className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
            />
            <button
              type="button"
              onClick={addGeneralRec}
              className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Añadir
            </button>
          </div>

          {value.recomendacionesGenerales.length === 0 ? (
            <p className="mt-2.5 text-xs text-slate-500">
              Sin recomendaciones generales registradas (lista vacía []).
            </p>
          ) : (
            <ul className="mt-3 space-y-1.5">
              {value.recomendacionesGenerales.map((rec, idx) => (
                <li
                  key={`${idx}-${rec}`}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                >
                  <input
                    type="text"
                    value={rec}
                    onChange={(e) => {
                      const next = [...value.recomendacionesGenerales];
                      next[idx] = e.target.value;
                      onChange({ ...value, recomendacionesGenerales: next });
                    }}
                    className="flex-1 bg-transparent text-slate-900 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...value,
                        recomendacionesGenerales:
                          value.recomendacionesGenerales.filter(
                            (_, i) => i !== idx
                          ),
                      })
                    }
                    className="text-slate-400 hover:text-rose-600"
                    title="Quitar recomendación"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
