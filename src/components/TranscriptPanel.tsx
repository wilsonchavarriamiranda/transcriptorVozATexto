"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  MessageSquareText,
  Search,
  ShieldAlert,
  UserRound,
} from "lucide-react";
import type {
  AlertasClinicas,
  SpeakerRole,
  SpeakerRoleMapping,
  TranscriptUtterance,
} from "@/lib/schemas/clinical-record";
import { AutoResizeTextarea } from "./AutoResizeTextarea";

interface TranscriptPanelProps {
  utterances: TranscriptUtterance[];
  speakerRoles: SpeakerRoleMapping[];
  audioDurationSeconds: number | null;
  audioPreviewUrl: string | null;
  alertasClinicas: AlertasClinicas;
  onChangeSpeakerRole: (speakerLabel: string, newRole: SpeakerRole) => void;
  onChangeAlertas: (updated: AlertasClinicas) => void;
}

const ALERT_FIELDS: ReadonlyArray<{
  key: keyof AlertasClinicas;
  label: string;
}> = [
  { key: "ideacionSuicida", label: "Ideación o intento suicida" },
  { key: "riesgoAutolesion", label: "Riesgo de autolesión" },
  { key: "violenciaORiesgoTerceros", label: "Violencia o riesgo hacia terceros" },
  { key: "sintomasAbstinenciaAguda", label: "Síntomas de abstinencia aguda" },
  { key: "otrasAlertas", label: "Otras alertas clínicas" },
];

function formatTimestamp(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function roleStyles(role: SpeakerRole): {
  badge: string;
  bubble: string;
} {
  switch (role) {
    case "Terapeuta":
      return {
        badge: "bg-indigo-100 text-indigo-800 border-indigo-200",
        bubble: "border-indigo-100 bg-indigo-50/40",
      };
    case "Paciente":
      return {
        badge: "bg-teal-100 text-teal-800 border-teal-200",
        bubble: "border-teal-100 bg-teal-50/40",
      };
    default:
      return {
        badge: "bg-amber-100 text-amber-800 border-amber-200",
        bubble: "border-amber-100 bg-amber-50/40",
      };
  }
}

export function TranscriptPanel({
  utterances,
  speakerRoles,
  audioDurationSeconds,
  audioPreviewUrl,
  alertasClinicas,
  onChangeSpeakerRole,
  onChangeAlertas,
}: TranscriptPanelProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [editingAlerts, setEditingAlerts] = useState(false);
  const [showSpeakerRoles, setShowSpeakerRoles] = useState(false);

  const activeAlerts = useMemo(
    () =>
      ALERT_FIELDS.filter((f) => {
        const val = alertasClinicas[f.key];
        return typeof val === "string" && val.trim().length > 0;
      }),
    [alertasClinicas]
  );

  const filteredUtterances = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return utterances;
    return utterances.filter(
      (u) =>
        u.text.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q) ||
        u.speakerLabel.toLowerCase().includes(q)
    );
  }, [searchQuery, utterances]);

  return (
    <div className="flex flex-col gap-3 lg:h-full lg:min-h-0">
      {/* Tarjeta compacta de Alertas Clínicas / Riesgo */}
      <div
        className={`shrink-0 rounded-2xl border p-3.5 shadow-sm ${
          activeAlerts.length > 0
            ? "border-rose-300 bg-rose-50/90"
            : "border-emerald-200 bg-emerald-50/50"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            {activeAlerts.length > 0 ? (
              <ShieldAlert className="h-4 w-4 shrink-0 text-rose-600" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            )}
            <div className="min-w-0">
              <h3
                className={`truncate text-xs font-semibold ${
                  activeAlerts.length > 0 ? "text-rose-900" : "text-emerald-900"
                }`}
              >
                {activeAlerts.length > 0
                  ? `Alertas clínicas detectadas (${activeAlerts.length})`
                  : "Sin alertas clínicas de riesgo detectadas"}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setEditingAlerts((prev) => !prev)}
            className="shrink-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            {editingAlerts ? "Cerrar" : "Revisar / editar"}
          </button>
        </div>

        {activeAlerts.length > 0 && !editingAlerts && (
          <ul className="mt-2.5 max-h-36 space-y-1.5 overflow-y-auto overscroll-contain pr-1">
            {activeAlerts.map((f) => (
              <li
                key={f.key}
                className="flex items-start gap-2 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs text-rose-900"
              >
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
                <div className="min-w-0 break-words">
                  <span className="font-semibold">{f.label}: </span>
                  <span>{alertasClinicas[f.key]}</span>
                </div>
              </li>
            ))}
          </ul>
        )}

        {editingAlerts && (
          <div className="mt-2.5 max-h-52 space-y-2 overflow-y-auto overscroll-contain border-t border-slate-200/70 pt-2.5 pr-1">
            {ALERT_FIELDS.map((f) => (
              <div key={f.key} className="min-w-0">
                <label className="block text-xs font-medium text-slate-700">
                  {f.label}
                </label>
                <AutoResizeTextarea
                  compact
                  autoMinHeight={34}
                  value={alertasClinicas[f.key] ?? ""}
                  placeholder="Sin alerta"
                  onChange={(e) => {
                    const val = e.target.value.trim();
                    onChangeAlertas({
                      ...alertasClinicas,
                      [f.key]: val.length > 0 ? e.target.value : null,
                    });
                  }}
                  className="mt-1 text-xs"
                />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Panel principal de transcripción diarizada con scroll prioritario independiente */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="shrink-0 border-b border-slate-100 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <MessageSquareText className="h-4 w-4 text-teal-600" />
              Transcripción Diarizada
              {utterances.length > 0 && (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                  {filteredUtterances.length}
                </span>
              )}
            </h3>

            <div className="flex items-center gap-2">
              {typeof audioDurationSeconds === "number" && (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                  <Clock className="h-3 w-3" />
                  {formatTimestamp(audioDurationSeconds * 1000)}
                </span>
              )}
              {speakerRoles.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowSpeakerRoles((prev) => !prev)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                >
                  <UserRound className="h-3 w-3 text-slate-500" />
                  Hablantes
                  {showSpeakerRoles ? (
                    <ChevronUp className="h-3 w-3" />
                  ) : (
                    <ChevronDown className="h-3 w-3" />
                  )}
                </button>
              )}
            </div>
          </div>

          {audioPreviewUrl && (
            <div className="mt-2.5">
              <audio controls src={audioPreviewUrl} className="h-8 w-full" />
            </div>
          )}

          {/* Reasignación de roles de hablantes (colapsable para dar máximo espacio al diálogo) */}
          {speakerRoles.length > 0 && showSpeakerRoles && (
            <div className="mt-2.5 space-y-2 rounded-xl border border-slate-100 bg-slate-50 p-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Roles de hablantes (ajustables manualmente)
              </p>
              <div className="flex flex-wrap gap-2">
                {speakerRoles.map((sr) => (
                  <div
                    key={sr.speakerLabel}
                    className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
                    title={sr.rationale}
                  >
                    <UserRound className="h-3.5 w-3.5 text-slate-400" />
                    <span className="font-semibold text-slate-700">
                      Hablante {sr.speakerLabel}:
                    </span>
                    <select
                      value={sr.role}
                      onChange={(e) =>
                        onChangeSpeakerRole(
                          sr.speakerLabel,
                          e.target.value as SpeakerRole
                        )
                      }
                      className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-xs font-medium text-slate-800 focus:border-teal-600 focus:outline-none"
                    >
                      <option value="Terapeuta">Terapeuta</option>
                      <option value="Paciente">Paciente</option>
                      <option value="Otro">Otro</option>
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Buscador en transcripción */}
          {utterances.length > 0 && (
            <div className="relative mt-2.5">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar palabras clave en la sesión..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none"
              />
            </div>
          )}
        </div>

        {/* Lista de intervenciones: ocupa todo el alto restante y hace scroll primero */}
        <div className="max-h-[60vh] min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-3.5 lg:max-h-none">
          {utterances.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
              Modo manual sin grabación adjunta. Puedes completar o editar todos
              los campos del expediente en la columna derecha.
            </div>
          ) : filteredUtterances.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              No se encontraron fragmentos que coincidan con &ldquo;
              {searchQuery}&rdquo;.
            </p>
          ) : (
            filteredUtterances.map((u, idx) => {
              const styles = roleStyles(u.role);
              return (
                <div
                  key={`${u.speakerLabel}-${u.startMs}-${idx}`}
                  className={`rounded-xl border p-3 ${styles.bubble}`}
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${styles.badge}`}
                    >
                      {u.role} (Hablante {u.speakerLabel})
                    </span>
                    <span className="font-mono text-[11px] text-slate-500">
                      {formatTimestamp(u.startMs)}
                    </span>
                  </div>
                  <p className="break-words text-sm leading-relaxed text-slate-800">
                    {u.text}
                  </p>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
