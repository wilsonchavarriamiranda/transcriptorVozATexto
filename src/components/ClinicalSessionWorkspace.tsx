"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  FileDown,
  FileText,
  Loader2,
  Mic,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import {
  createEmptyAlertasClinicas,
  createEmptyInformeValoracion,
  createEmptyValoracionInicial,
} from "@/lib/schemas/defaults";
import type {
  AlertasClinicas,
  ClinicalExpedienteData,
  ConfirmedClinicalRecord,
  InformeValoracion,
  ProcessedSessionDraft,
  RecordStatus,
  SpeakerRole,
  SpeakerRoleMapping,
  TranscriptUtterance,
  ValoracionInicial,
} from "@/lib/schemas/clinical-record";
import { AudioRecorder } from "./AudioRecorder";
import { InformeValoracionForm } from "./InformeValoracionForm";
import { TranscriptPanel } from "./TranscriptPanel";
import { ValoracionInicialForm } from "./ValoracionInicialForm";

interface TranscriptState {
  id: string;
  fullText: string;
  audioDurationSeconds: number | null;
  speakerRoles: SpeakerRoleMapping[];
  utterances: TranscriptUtterance[];
}

type ActiveFormView = "all" | "valoracion" | "informe";

export function ClinicalSessionWorkspace() {
  const [hasActiveWorkspace, setHasActiveWorkspace] = useState(false);
  const [showRecorderPanel, setShowRecorderPanel] = useState(true);
  const [activeFormView, setActiveFormView] = useState<ActiveFormView>("all");

  const [draftId, setDraftId] = useState<string | null>(null);
  const [status, setStatus] = useState<RecordStatus>("draft_pending_review");
  const [confirmedRecordId, setConfirmedRecordId] = useState<string | null>(
    null
  );

  const [transcript, setTranscript] = useState<TranscriptState | null>(null);
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null);
  const audioPreviewUrlRef = useRef<string | null>(null);
  const formScrollRef = useRef<HTMLElement | null>(null);

  const [valoracionInicial, setValoracionInicial] =
    useState<ValoracionInicial | null>(null);
  const [informeValoracion, setInformeValoracion] =
    useState<InformeValoracion | null>(null);
  const [alertasClinicas, setAlertasClinicas] = useState<AlertasClinicas>(
    createEmptyAlertasClinicas
  );

  // Revisión humana obligatoria
  const [humanReviewed, setHumanReviewed] = useState(false);
  const [reviewerName, setReviewerName] = useState("");
  const [reviewerNotes, setReviewerNotes] = useState("");

  // Acciones de confirmación / exportación / síntesis IA
  const [isConfirming, setIsConfirming] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isSynthesizingInforme, setIsSynthesizingInforme] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const replaceAudioPreviewUrl = useCallback((nextUrl: string | null) => {
    if (audioPreviewUrlRef.current) {
      URL.revokeObjectURL(audioPreviewUrlRef.current);
    }
    audioPreviewUrlRef.current = nextUrl;
    setAudioPreviewUrl(nextUrl);
  }, []);

  useEffect(() => {
    return () => {
      if (audioPreviewUrlRef.current) {
        URL.revokeObjectURL(audioPreviewUrlRef.current);
      }
    };
  }, []);

  const informeFilledCount = useMemo(() => {
    if (!informeValoracion) return 0;
    let count = 0;
    if (informeValoracion.historiaVida.trim()) count += 1;
    if (informeValoracion.historiaConsumo.trim()) count += 1;
    if (
      informeValoracion.patronesConsumo.inicio.trim() ||
      informeValoracion.patronesConsumo.actual.trim() ||
      informeValoracion.patronesConsumo.reaccion.trim()
    ) {
      count += 1;
    }
    if (informeValoracion.actitudGeneralExamenMental.trim()) count += 1;
    if (informeValoracion.factoresRiesgo.length > 0) count += 1;
    if (informeValoracion.factoresProtectores.length > 0) count += 1;
    if (informeValoracion.impresionDiagnostica.trim()) count += 1;
    if (informeValoracion.impresionMotivacional.trim()) count += 1;
    return count;
  }, [informeValoracion]);

  const handleDraftReady = (
    draft: ProcessedSessionDraft,
    previewUrl: string | null
  ) => {
    if (draft.sessionType !== "valoracion_inicial") return;

    setDraftId(draft.draftId);
    setStatus("draft_pending_review");
    setConfirmedRecordId(null);
    setHumanReviewed(false);
    setFeedback(null);
    replaceAudioPreviewUrl(previewUrl);

    setTranscript({
      id: draft.transcript.id,
      fullText: draft.transcript.fullText,
      audioDurationSeconds: draft.transcript.audioDurationSeconds,
      speakerRoles: draft.transcript.speakerRoles,
      utterances: draft.transcript.utterances,
    });
    setAlertasClinicas(draft.alertasClinicas);
    setValoracionInicial(draft.valoracionInicial);
    setInformeValoracion(draft.informeValoracion);

    setHasActiveWorkspace(true);
    setShowRecorderPanel(false);
    setActiveFormView("all");
  };

  const handleStartManualBlank = () => {
    setDraftId(null);
    setStatus("draft_pending_review");
    setConfirmedRecordId(null);
    setHumanReviewed(false);
    setFeedback(null);
    replaceAudioPreviewUrl(null);
    setTranscript(null);
    setAlertasClinicas(createEmptyAlertasClinicas());
    setValoracionInicial(createEmptyValoracionInicial());
    setInformeValoracion(createEmptyInformeValoracion());

    setHasActiveWorkspace(true);
    setShowRecorderPanel(false);
    setActiveFormView("all");
  };

  const markDirtyForReview = () => {
    if (status === "confirmed") {
      setStatus("draft_pending_review");
      setConfirmedRecordId(null);
      setHumanReviewed(false);
    }
  };

  const handleChangeSpeakerRole = (
    speakerLabel: string,
    newRole: SpeakerRole
  ) => {
    if (!transcript) return;
    const normalized = speakerLabel.trim().toUpperCase();
    setTranscript({
      ...transcript,
      speakerRoles: transcript.speakerRoles.map((sr) =>
        sr.speakerLabel.trim().toUpperCase() === normalized
          ? { ...sr, role: newRole }
          : sr
      ),
      utterances: transcript.utterances.map((u) =>
        u.speakerLabel.trim().toUpperCase() === normalized
          ? { ...u, role: newRole }
          : u
      ),
    });
    markDirtyForReview();
  };

  const handleSynthesizeInforme = async () => {
    if (!valoracionInicial) return;
    setIsSynthesizingInforme(true);
    setFeedback(null);

    try {
      const response = await fetch("/api/sessions/synthesize-informe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          valoracionInicial,
          utterances: transcript?.utterances,
        }),
      });

      const json = (await response.json()) as
        | { informeValoracion: InformeValoracion }
        | { error?: string };

      if (!response.ok || !("informeValoracion" in json)) {
        const msg =
          "error" in json && typeof json.error === "string"
            ? json.error
            : "No se pudo interpretar el Informe de Valoración con IA.";
        throw new Error(msg);
      }

      setInformeValoracion(json.informeValoracion);
      markDirtyForReview();
      setFeedback({
        type: "success",
        message:
          "Informe de Valoración (historia de vida, consumo, patrones e impresiones) actualizado por la IA. Revísalo antes de exportar.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err instanceof Error
            ? err.message
            : "Error al interpretar el Informe de Valoración con IA.",
      });
    } finally {
      setIsSynthesizingInforme(false);
    }
  };

  const buildCurrentExpedienteData = (): ClinicalExpedienteData => ({
    valoracionInicial: valoracionInicial ?? createEmptyValoracionInicial(),
    informeValoracion: informeValoracion ?? createEmptyInformeValoracion(),
    alertasClinicas,
  });

  const handleConfirmSession = async () => {
    if (!humanReviewed || !valoracionInicial) return;
    setIsConfirming(true);
    setFeedback(null);

    try {
      const response = await fetch("/api/sessions/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          draftId: draftId ?? undefined,
          sessionType: "valoracion_inicial",
          humanReviewed: true,
          reviewerName: reviewerName.trim() || undefined,
          reviewerNotes: reviewerNotes.trim() || undefined,
          transcript: transcript
            ? {
                id: transcript.id,
                fullText: transcript.fullText,
                speakerRoles: transcript.speakerRoles,
                utterances: transcript.utterances,
              }
            : undefined,
          data: buildCurrentExpedienteData(),
        }),
      });

      const json = (await response.json()) as
        | ConfirmedClinicalRecord
        | { error?: string };

      if (!response.ok) {
        const msg =
          "error" in json && typeof json.error === "string"
            ? json.error
            : "Error al confirmar la nota clínica.";
        throw new Error(msg);
      }

      const confirmed = json as ConfirmedClinicalRecord;
      setStatus("confirmed");
      setConfirmedRecordId(confirmed.recordId);
      setFeedback({
        type: "success",
        message: `Expediente confirmado correctamente (ID: ${confirmed.recordId}). Ya puedes descargar el archivo .docx.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err instanceof Error
            ? err.message
            : "No se pudo confirmar la valoración inicial.",
      });
    } finally {
      setIsConfirming(false);
    }
  };

  const handleExportCurrentDocx = async () => {
    if (!humanReviewed || !valoracionInicial) return;
    setIsExporting(true);
    setFeedback(null);

    try {
      const response = await fetch("/api/sessions/export-docx", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          humanReviewed: true,
          data: buildCurrentExpedienteData(),
        }),
      });

      if (!response.ok) {
        let errorText = `Error HTTP ${response.status} al exportar el .docx.`;
        try {
          const errJson = (await response.json()) as { error?: string };
          if (errJson.error) errorText = errJson.error;
        } catch {
          // non-JSON response
        }
        throw new Error(errorText);
      }

      const blob = await response.blob();
      const disposition = response.headers.get("Content-Disposition") ?? "";
      const match = disposition.match(/filename="([^"]+)"/i);
      const downloadName = match?.[1] ?? "expediente_clinico.docx";

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = downloadName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      setFeedback({
        type: "success",
        message: `Expediente institucional descargado correctamente (${downloadName}).`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err instanceof Error
            ? err.message
            : "No se pudo generar el archivo .docx.",
      });
    } finally {
      setIsExporting(false);
    }
  };

  const isSplitPaneActive =
    hasActiveWorkspace && Boolean(valoracionInicial) && !showRecorderPanel;

  const switchFormView = (view: ActiveFormView) => {
    setActiveFormView(view);
    if (formScrollRef.current) {
      formScrollRef.current.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  return (
    <div
      className={`flex flex-col bg-slate-50 ${
        isSplitPaneActive ? "min-h-screen lg:h-screen lg:overflow-hidden" : "min-h-screen"
      }`}
    >
      {/* Barra superior institucional */}
      <header className="sticky top-0 z-30 shrink-0 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-700 text-white shadow-sm">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold leading-tight text-slate-900">
                Valoración Inicial Psicología
              </h1>
              <p className="text-xs text-slate-500">
                Transcripción diarizada y prellenado de expediente · Revisión
                humana obligatoria
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {hasActiveWorkspace && (
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                  status === "confirmed"
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-amber-100 text-amber-900"
                }`}
              >
                {status === "confirmed" ? (
                  <>
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Confirmado por profesional
                  </>
                ) : (
                  <>
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Borrador pendiente de revisión
                  </>
                )}
              </span>
            )}

            {hasActiveWorkspace && (
              <button
                type="button"
                onClick={() => setShowRecorderPanel((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Mic className="h-3.5 w-3.5 text-teal-600" />
                {showRecorderPanel ? "Ocultar grabador" : "Grabar / subir audio"}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Contenido principal: panel dividido independiente en desktop para que la izquierda haga scroll de inmediato */}
      <main
        className={`mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 ${
          isSplitPaneActive ? "lg:min-h-0 lg:overflow-hidden" : "pb-6"
        }`}
      >
        {showRecorderPanel && (
          <div className="shrink-0">
            <AudioRecorder
              onDraftReady={handleDraftReady}
              onStartManualBlank={handleStartManualBlank}
            />
          </div>
        )}

        {hasActiveWorkspace && valoracionInicial && informeValoracion && (
          <>
            {status === "draft_pending_review" && (
              <div className="flex shrink-0 items-center gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs text-amber-950">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                <p>
                  <strong className="font-semibold">
                    Borrador pendiente de revisión:
                  </strong>{" "}
                  verifica cada campo frente a la transcripción. Los datos no
                  mencionados permanecen en blanco o con casillas desmarcadas.
                </p>
              </div>
            )}

            <div
              className={`grid grid-cols-1 gap-5 lg:grid-cols-12 ${
                isSplitPaneActive
                  ? "lg:min-h-0 lg:flex-1 lg:overflow-hidden"
                  : "items-start"
              }`}
            >
              {/* COLUMNA IZQUIERDA: Scroll independiente prioritario */}
              <aside
                className={
                  isSplitPaneActive
                    ? "lg:col-span-5 lg:flex lg:h-full lg:min-h-0 lg:flex-col lg:overflow-hidden"
                    : "lg:sticky lg:top-20 lg:col-span-5 lg:flex lg:h-[calc(100vh-11rem)] lg:flex-col lg:overflow-hidden"
                }
              >
                <TranscriptPanel
                  utterances={transcript?.utterances ?? []}
                  speakerRoles={transcript?.speakerRoles ?? []}
                  audioDurationSeconds={transcript?.audioDurationSeconds ?? null}
                  audioPreviewUrl={audioPreviewUrl}
                  alertasClinicas={alertasClinicas}
                  onChangeSpeakerRole={handleChangeSpeakerRole}
                  onChangeAlertas={(next) => {
                    setAlertasClinicas(next);
                    markDirtyForReview();
                  }}
                />
              </aside>

              {/* COLUMNA DERECHA: Formularios con su propio scroll independiente */}
              <section
                ref={formScrollRef}
                className={
                  isSplitPaneActive
                    ? "min-w-0 space-y-5 lg:col-span-7 lg:h-full lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:pr-1"
                    : "min-w-0 space-y-5 lg:col-span-7"
                }
              >
                {/* Selector rápido entre Valoración Inicial e Informe de Valoración */}
                <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white/95 p-2 shadow-sm backdrop-blur">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => switchFormView("all")}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        activeFormView === "all"
                          ? "bg-teal-700 text-white"
                          : "text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      Ver todo
                    </button>
                    <button
                      type="button"
                      onClick={() => switchFormView("valoracion")}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        activeFormView === "valoracion"
                          ? "bg-teal-700 text-white"
                          : "text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      1. Valoración Inicial
                    </button>
                    <button
                      type="button"
                      onClick={() => switchFormView("informe")}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        activeFormView === "informe"
                          ? "bg-teal-700 text-white"
                          : "text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      2. Informe de Valoración
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                          activeFormView === "informe"
                            ? "bg-white/20 text-white"
                            : informeFilledCount > 0
                              ? "bg-teal-100 text-teal-800"
                              : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {informeFilledCount}/8
                      </span>
                    </button>
                  </div>
                </div>

                {(activeFormView === "all" ||
                  activeFormView === "valoracion") && (
                  <ValoracionInicialForm
                    value={valoracionInicial}
                    onChange={(next) => {
                      setValoracionInicial(next);
                      markDirtyForReview();
                    }}
                  />
                )}

                {(activeFormView === "all" || activeFormView === "informe") && (
                  <InformeValoracionForm
                    value={informeValoracion}
                    onChange={(next) => {
                      setInformeValoracion(next);
                      markDirtyForReview();
                    }}
                    onSynthesizeWithAI={() => void handleSynthesizeInforme()}
                    isSynthesizing={isSynthesizingInforme}
                  />
                )}
              </section>
            </div>
          </>
        )}
      </main>

      {/* Barra inferior de Revisión Humana Obligatoria, Confirmación y Exportación .docx */}
      {hasActiveWorkspace && (
        <footer
          className={`z-30 shrink-0 border-t border-slate-200 bg-white/95 shadow-lg backdrop-blur ${
            isSplitPaneActive ? "sticky bottom-0 lg:static" : "sticky bottom-0"
          }`}
        >
          <div className="mx-auto max-w-7xl space-y-2 px-4 py-3 sm:px-6">
            {feedback && (
              <div
                className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
                  feedback.type === "success"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                    : "border-rose-200 bg-rose-50 text-rose-800"
                }`}
              >
                <span className="flex items-center gap-2">
                  {feedback.type === "success" ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
                  )}
                  {feedback.message}
                </span>
                <button
                  type="button"
                  onClick={() => setFeedback(null)}
                  className="text-slate-400 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800">
                  <input
                    type="checkbox"
                    checked={humanReviewed}
                    onChange={(e) => setHumanReviewed(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                  />
                  <span>
                    <strong className="font-semibold text-slate-900">
                      Revisión humana obligatoria:
                    </strong>{" "}
                    certifico que revisé y validé clínicamente este borrador.
                  </span>
                </label>

                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    placeholder="Profesional responsable (opcional)"
                    value={reviewerName}
                    onChange={(e) => setReviewerName(e.target.value)}
                    className="w-52 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 focus:border-teal-600 focus:outline-none"
                  />
                  <input
                    type="text"
                    placeholder="Nota de revisión (opcional)"
                    value={reviewerNotes}
                    onChange={(e) => setReviewerNotes(e.target.value)}
                    className="w-44 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 focus:border-teal-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={!humanReviewed || isConfirming}
                  onClick={() => void handleConfirmSession()}
                  className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isConfirming ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ClipboardCheck className="h-4 w-4" />
                  )}
                  {confirmedRecordId
                    ? "Volver a confirmar"
                    : "Confirmar nota clínica"}
                </button>

                <button
                  type="button"
                  disabled={!humanReviewed || isExporting}
                  onClick={() => void handleExportCurrentDocx()}
                  className="inline-flex items-center gap-2 rounded-xl border border-teal-700 bg-white px-4 py-2.5 text-xs font-semibold text-teal-800 shadow-sm transition hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isExporting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <FileDown className="h-4 w-4" />
                  )}
                  Exportar Expediente (.docx)
                </button>
              </div>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
