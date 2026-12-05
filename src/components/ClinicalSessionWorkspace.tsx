"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  FileDown,
  FileText,
  Loader2,
  Mic,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  createEmptyAlertasClinicas,
  createEmptyValoracionInicial,
} from "@/lib/schemas/defaults";
import type {
  AlertasClinicas,
  ClinicalExpedienteData,
  ConfirmedClinicalRecord,
  ProcessedSessionDraft,
  RecordStatus,
  SpeakerRole,
  SpeakerRoleMapping,
  TranscriptUtterance,
  ValoracionInicial,
} from "@/lib/schemas/clinical-record";
import { AudioRecorder } from "./AudioRecorder";
import { TranscriptPanel } from "./TranscriptPanel";
import { ValoracionInicialForm } from "./ValoracionInicialForm";

interface TranscriptState {
  id: string;
  fullText: string;
  audioDurationSeconds: number | null;
  speakerRoles: SpeakerRoleMapping[];
  utterances: TranscriptUtterance[];
}

export function ClinicalSessionWorkspace() {
  const [hasActiveWorkspace, setHasActiveWorkspace] = useState(false);
  const [showRecorderPanel, setShowRecorderPanel] = useState(true);

  const [draftId, setDraftId] = useState<string | null>(null);
  const [status, setStatus] = useState<RecordStatus>("draft_pending_review");
  const [confirmedRecordId, setConfirmedRecordId] = useState<string | null>(
    null
  );

  const [transcript, setTranscript] = useState<TranscriptState | null>(null);
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null);
  const audioPreviewUrlRef = useRef<string | null>(null);

  const [valoracionInicial, setValoracionInicial] =
    useState<ValoracionInicial | null>(null);
  const [alertasClinicas, setAlertasClinicas] = useState<AlertasClinicas>(
    createEmptyAlertasClinicas
  );

  // Revisión humana obligatoria
  const [humanReviewed, setHumanReviewed] = useState(false);
  const [reviewerName, setReviewerName] = useState("");
  const [reviewerNotes, setReviewerNotes] = useState("");

  // Acciones de confirmación / exportación
  const [isConfirming, setIsConfirming] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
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

    setHasActiveWorkspace(true);
    setShowRecorderPanel(false);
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

    setHasActiveWorkspace(true);
    setShowRecorderPanel(false);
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

  const buildCurrentExpedienteData = (): ClinicalExpedienteData => ({
    valoracionInicial: valoracionInicial ?? createEmptyValoracionInicial(),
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
        message: `Valoración Inicial confirmada correctamente (ID: ${confirmed.recordId}). Ya puedes descargar el expediente .docx.`,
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

  return (
    <div className="min-h-screen bg-slate-50 pb-28">
      {/* Barra superior institucional */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-700 text-white shadow-sm">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold leading-tight text-slate-900">
                Valoración Inicial Psicología
              </h1>
              <p className="text-xs text-slate-500">
                Transcripción diarizada y prellenado de expediente · Revisión humana obligatoria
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

      {/* Contenido principal */}
      <main className="mx-auto max-w-7xl space-y-6 px-4 pt-6 sm:px-6">
        {showRecorderPanel && (
          <AudioRecorder
            onDraftReady={handleDraftReady}
            onStartManualBlank={handleStartManualBlank}
          />
        )}

        {/* Espacio de trabajo en DOS COLUMNAS */}
        {hasActiveWorkspace && valoracionInicial && (
          <>
            {status === "draft_pending_review" && (
              <div className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                <div>
                  <p className="font-semibold">
                    Borrador generado para revisión profesional (status:
                    draft_pending_review)
                  </p>
                  <p className="text-xs text-amber-900">
                    Verifica cada campo frente a la transcripción diarizada. Los datos
                    no mencionados permanecen como &ldquo;No refiere&rdquo;, casillas
                    desmarcadas o en blanco. Ningún expediente se guarda ni exporta
                    hasta marcar la revisión humana obligatoria.
                  </p>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
              {/* COLUMNA IZQUIERDA: Transcripción diarizada + alertas clínicas */}
              <aside className="lg:sticky lg:top-20 lg:col-span-5">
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

              {/* COLUMNA DERECHA: Formulario de Valoración Inicial */}
              <section className="lg:col-span-7">
                <ValoracionInicialForm
                  value={valoracionInicial}
                  onChange={(next) => {
                    setValoracionInicial(next);
                    markDirtyForReview();
                  }}
                />
              </section>
            </div>
          </>
        )}
      </main>

      {/* Barra fija inferior de Revisión Humana Obligatoria, Confirmación y Exportación .docx */}
      {hasActiveWorkspace && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 shadow-lg backdrop-blur">
          <div className="mx-auto max-w-7xl space-y-2.5 px-4 py-3 sm:px-6">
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
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 text-rose-600" />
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
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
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
                    className="w-56 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 focus:border-teal-600 focus:outline-none"
                  />
                  <input
                    type="text"
                    placeholder="Nota de revisión (opcional)"
                    value={reviewerNotes}
                    onChange={(e) => setReviewerNotes(e.target.value)}
                    className="w-48 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 focus:border-teal-600 focus:outline-none"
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
        </div>
      )}
    </div>
  );
}
