"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Download,
  FileAudio,
  HardDrive,
  Loader2,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Square,
  Trash2,
  Upload,
} from "lucide-react";
import {
  appendRecordingChunk,
  assembleRecordingBlob,
  createRecordingBackup,
  deleteRecordingBackup,
  listRecordingBackups,
  updateRecordingBackupStatus,
  type StoredRecordingMeta,
} from "@/lib/client/audio-backup-db";
import type {
  ProcessedSessionDraft,
  SessionType,
} from "@/lib/schemas/clinical-record";

interface AudioRecorderProps {
  onDraftReady: (
    draft: ProcessedSessionDraft,
    audioPreviewUrl: string | null
  ) => void;
  onStartManualBlank: () => void;
}

type RecorderPhase = "idle" | "recording" | "paused" | "ready";

function pickBestMimeType(): string {
  if (typeof window === "undefined" || typeof MediaRecorder === "undefined") {
    return "audio/webm";
  }
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return "";
}

function formatDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function extensionFromMime(mime: string): string {
  if (mime.includes("mp4") || mime.includes("m4a")) return "m4a";
  if (mime.includes("ogg")) return "ogg";
  if (mime.includes("mpeg") || mime.includes("mp3")) return "mp3";
  if (mime.includes("wav")) return "wav";
  return "webm";
}

export function AudioRecorder({
  onDraftReady,
  onStartManualBlank,
}: AudioRecorderProps) {
  const sessionType: SessionType = "valoracion_inicial";
  const [phase, setPhase] = useState<RecorderPhase>("idle");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioFileName, setAudioFileName] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [activeBackupId, setActiveBackupId] = useState<string | null>(null);
  const [backedUpChunks, setBackedUpChunks] = useState(0);
  const [backups, setBackups] = useState<StoredRecordingMeta[]>([]);
  const [showBackups, setShowBackups] = useState(false);

  const [isProcessing, setIsProcessing] = useState(false);
  const [processingStage, setProcessingStage] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const chunkIndexRef = useRef(0);
  const elapsedRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const currentBackupIdRef = useRef<string | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const refreshBackups = useCallback(async () => {
    try {
      const list = await listRecordingBackups();
      setBackups(list);
    } catch {
      // IndexedDB unavailable in private/restricted mode
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    listRecordingBackups()
      .then((list) => {
        if (!cancelled) {
          setBackups(list);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const stopAudioMeter = useCallback(() => {
    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (audioContextRef.current) {
      void audioContextRef.current.close().catch(() => undefined);
      audioContextRef.current = null;
    }
    setMicLevel(0);
  }, []);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  const stopTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopTimer();
      stopAudioMeter();
      stopStream();
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, [stopAudioMeter, stopStream, stopTimer]);

  const replacePreviewUrl = useCallback((blob: Blob | null) => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    if (!blob) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(blob);
    previewUrlRef.current = url;
    setPreviewUrl(url);
  }, []);

  const startAudioMeter = useCallback((stream: MediaStream) => {
    try {
      const ctx = new AudioContext();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      audioContextRef.current = ctx;

      const data = new Uint8Array(analyser.frequencyBinCount);
      const update = () => {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i += 1) {
          const normalized = (data[i] - 128) / 128;
          sum += normalized * normalized;
        }
        const rms = Math.sqrt(sum / data.length);
        setMicLevel(Math.min(100, Math.round(rms * 260)));
        animFrameRef.current = requestAnimationFrame(update);
      };
      update();
    } catch {
      // Visual meter is optional; recording works without it
    }
  }, []);

  const startRecording = async () => {
    setErrorMessage(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setErrorMessage(
        "Este navegador no soporta grabación de audio con micrófono. Puedes subir un archivo de audio."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;

      const mimeType = pickBestMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      const backupId = `rec_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      currentBackupIdRef.current = backupId;
      setActiveBackupId(backupId);
      chunksRef.current = [];
      chunkIndexRef.current = 0;
      elapsedRef.current = 0;
      setElapsedSeconds(0);
      setBackedUpChunks(0);
      setAudioBlob(null);
      setAudioFileName(null);
      replacePreviewUrl(null);

      try {
        await createRecordingBackup({
          id: backupId,
          sessionType,
          mimeType: recorder.mimeType || mimeType || "audio/webm",
        });
      } catch {
        // Continue recording even if IndexedDB fails
      }

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
          const idx = chunkIndexRef.current;
          chunkIndexRef.current += 1;
          const bId = currentBackupIdRef.current;
          if (bId) {
            void appendRecordingChunk({
              recordingId: bId,
              index: idx,
              blob: event.data,
              durationSeconds: elapsedRef.current,
            })
              .then(() => {
                setBackedUpChunks((prev) => prev + 1);
              })
              .catch(() => undefined);
          }
        }
      };

      recorder.onstop = () => {
        stopTimer();
        stopAudioMeter();
        stopStream();

        const finalMime = recorder.mimeType || mimeType || "audio/webm";
        const assembled = new Blob(chunksRef.current, { type: finalMime });
        setAudioBlob(assembled);
        setAudioFileName(
          `sesion_${sessionType}_${new Date().toISOString().slice(0, 10)}.${extensionFromMime(finalMime)}`
        );
        replacePreviewUrl(assembled);
        setPhase("ready");

        const bId = currentBackupIdRef.current;
        if (bId) {
          void updateRecordingBackupStatus({
            recordingId: bId,
            status: "ready",
            durationSeconds: elapsedRef.current,
          })
            .then(() => refreshBackups())
            .catch(() => undefined);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(5000); // Respaldo incremental cada 5 segundos
      startAudioMeter(stream);

      timerRef.current = window.setInterval(() => {
        elapsedRef.current += 1;
        setElapsedSeconds(elapsedRef.current);
      }, 1000);

      setPhase("recording");
    } catch (err) {
      stopStream();
      setErrorMessage(
        err instanceof Error
          ? `No se pudo acceder al micrófono: ${err.message}`
          : "No se pudo acceder al micrófono. Verifica los permisos del navegador."
      );
    }
  };

  const pauseRecording = () => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state === "recording") {
      rec.pause();
      stopTimer();
      setPhase("paused");
    }
  };

  const resumeRecording = () => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state === "paused") {
      rec.resume();
      timerRef.current = window.setInterval(() => {
        elapsedRef.current += 1;
        setElapsedSeconds(elapsedRef.current);
      }, 1000);
      setPhase("recording");
    }
  };

  const stopRecording = () => {
    const rec = mediaRecorderRef.current;
    if (rec && (rec.state === "recording" || rec.state === "paused")) {
      rec.stop();
    }
  };

  const resetCurrentAudio = () => {
    setAudioBlob(null);
    setAudioFileName(null);
    setActiveBackupId(null);
    currentBackupIdRef.current = null;
    setElapsedSeconds(0);
    elapsedRef.current = 0;
    setBackedUpChunks(0);
    replacePreviewUrl(null);
    setErrorMessage(null);
    setPhase("idle");
  };

  const handleFileSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setErrorMessage(null);
    setAudioBlob(file);
    setAudioFileName(file.name);
    setActiveBackupId(null);
    currentBackupIdRef.current = null;
    replacePreviewUrl(file);
    setPhase("ready");
    event.target.value = "";
  };

  const handleRestoreBackup = async (backupId: string) => {
    setErrorMessage(null);
    try {
      const result = await assembleRecordingBlob(backupId);
      if (!result || result.blob.size === 0) {
        setErrorMessage("El respaldo seleccionado no contiene fragmentos de audio.");
        return;
      }
      setAudioBlob(result.blob);
      setAudioFileName(
        `respaldo_${result.meta.sessionType}_${result.meta.createdAt.slice(0, 10)}.${extensionFromMime(result.meta.mimeType)}`
      );
      setElapsedSeconds(result.meta.durationSeconds);
      setActiveBackupId(backupId);
      currentBackupIdRef.current = backupId;
      replacePreviewUrl(result.blob);
      setPhase("ready");
      setShowBackups(false);
    } catch {
      setErrorMessage("No se pudo recuperar el respaldo desde IndexedDB.");
    }
  };

  const handleDownloadBackup = async (backupId: string) => {
    try {
      const result = await assembleRecordingBlob(backupId);
      if (!result) return;
      const url = URL.createObjectURL(result.blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `respaldo_${result.meta.sessionType}_${result.meta.createdAt.slice(0, 10)}.${extensionFromMime(result.meta.mimeType)}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setErrorMessage("No se pudo descargar el respaldo local.");
    }
  };

  const handleDeleteBackup = async (backupId: string) => {
    try {
      await deleteRecordingBackup(backupId);
      if (activeBackupId === backupId) {
        setActiveBackupId(null);
      }
      await refreshBackups();
    } catch {
      setErrorMessage("No se pudo eliminar el respaldo de IndexedDB.");
    }
  };

  const handleProcessAudio = async () => {
    if (!audioBlob) return;
    setIsProcessing(true);
    setErrorMessage(null);
    setProcessingStage(
      "Subiendo audio y transcribiendo hablantes con AssemblyAI (universal-2, español)..."
    );

    try {
      const formData = new FormData();
      const fileName =
        audioFileName ||
        `sesion_${sessionType}.${extensionFromMime(audioBlob.type)}`;
      const audioFile =
        audioBlob instanceof File
          ? audioBlob
          : new File([audioBlob], fileName, {
              type: audioBlob.type || "audio/webm",
            });

      formData.append("audio", audioFile);
      formData.append("sessionType", sessionType);

      // Actualización visual intermedia si tarda > 6s
      const stageTimer = window.setTimeout(() => {
        setProcessingStage(
          "Infiriendo roles de hablantes y estructurando borrador clínico con Gemini Flash-Lite..."
        );
      }, 6000);

      const response = await fetch("/api/sessions/process", {
        method: "POST",
        body: formData,
      });

      window.clearTimeout(stageTimer);

      const json = (await response.json()) as
        | ProcessedSessionDraft
        | { error?: string };

      if (!response.ok) {
        const errMsg =
          "error" in json && typeof json.error === "string"
            ? json.error
            : `Error HTTP ${response.status} al procesar la sesión.`;
        throw new Error(errMsg);
      }

      if (activeBackupId) {
        await updateRecordingBackupStatus({
          recordingId: activeBackupId,
          status: "processed",
        }).catch(() => undefined);
        await refreshBackups();
      }

      // Creamos un URL independiente para el reproductor del Workspace
      const workspaceAudioUrl = URL.createObjectURL(audioBlob);
      onDraftReady(json as ProcessedSessionDraft, workspaceAudioUrl);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "No se pudo procesar el audio. El respaldo sigue seguro en tu navegador."
      );
    } finally {
      setIsProcessing(false);
      setProcessingStage("");
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 px-6 py-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Valoración Inicial Psicología — Grabación de Sesión
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Graba directamente desde el navegador con respaldo automático cada 5s en
              IndexedDB o sube un audio existente para prellenar el formulario.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowBackups((prev) => !prev)}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
            >
              <HardDrive className="h-4 w-4 text-teal-600" />
              Respaldos IndexedDB ({backups.length})
            </button>
          </div>
        </div>
      </div>

      {/* Panel de respaldos recuperables en IndexedDB */}
      {showBackups && (
        <div className="border-b border-slate-100 bg-slate-50/80 px-6 py-4">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-700">
              <Database className="h-4 w-4 text-teal-600" />
              Audios respaldados localmente en este navegador
            </h3>
            <span className="text-xs text-slate-500">
              Se conservan ante cierres accidentales o fallos de red
            </span>
          </div>

          {backups.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">
              No hay grabaciones respaldadas en IndexedDB todavía.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
              {backups.map((b) => (
                <li
                  key={b.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 font-medium text-slate-800">
                      <span>
                        {b.sessionType === "valoracion_inicial"
                          ? "Valoración Inicial"
                          : "Sesión Individual"}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          b.status === "processed"
                            ? "bg-emerald-50 text-emerald-700"
                            : b.status === "recording"
                              ? "bg-amber-50 text-amber-700"
                              : "bg-sky-50 text-sky-700"
                        }`}
                      >
                        {b.status === "processed"
                          ? "Procesado"
                          : b.status === "recording"
                            ? "Interrumpido (recuperable)"
                            : "Listo"}
                      </span>
                    </div>
                    <p className="text-slate-500">
                      {new Date(b.createdAt).toLocaleString("es-CR")} ·{" "}
                      {formatDuration(b.durationSeconds)} · {formatBytes(b.totalBytes)} (
                      {b.chunkCount} fragmentos)
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleRestoreBackup(b.id)}
                      className="inline-flex items-center gap-1 rounded-md border border-teal-200 bg-teal-50 px-2.5 py-1.5 font-medium text-teal-800 hover:bg-teal-100"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Recuperar
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDownloadBackup(b.id)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
                      title="Descargar copia local"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteBackup(b.id)}
                      className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2.5 py-1.5 font-medium text-rose-600 hover:bg-rose-50"
                      title="Eliminar respaldo local"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Zona principal de controles de grabación / carga */}
      <div className="p-6">
        <div className="flex flex-col items-center justify-between gap-6 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 md:flex-row">
          <div className="flex items-center gap-4">
            <div
              className={`flex h-14 w-14 items-center justify-center rounded-full transition ${
                phase === "recording"
                  ? "animate-pulse bg-rose-100 text-rose-600 ring-4 ring-rose-50"
                  : phase === "paused"
                    ? "bg-amber-100 text-amber-700"
                    : phase === "ready"
                      ? "bg-teal-100 text-teal-700"
                      : "bg-slate-200 text-slate-600"
              }`}
            >
              {phase === "ready" ? (
                <FileAudio className="h-7 w-7" />
              ) : (
                <Mic className="h-7 w-7" />
              )}
            </div>

            <div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-2xl font-bold tracking-tight text-slate-900">
                  {formatDuration(elapsedSeconds)}
                </span>
                {phase === "recording" && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-medium text-rose-700">
                    <span className="h-2 w-2 rounded-full bg-rose-600" />
                    Grabando · {backedUpChunks} fragmentos en IndexedDB
                  </span>
                )}
                {phase === "paused" && (
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                    En pausa
                  </span>
                )}
                {phase === "ready" && audioBlob && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Listo ({formatBytes(audioBlob.size)})
                  </span>
                )}
              </div>

              {/* Medidor de nivel de micrófono */}
              {phase === "recording" ? (
                <div className="mt-2 flex items-center gap-2">
                  <span className="text-[11px] font-medium text-slate-500">
                    Nivel mic:
                  </span>
                  <div className="h-2 w-40 overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-teal-500 transition-all duration-75"
                      style={{ width: `${Math.max(4, micLevel)}%` }}
                    />
                  </div>
                </div>
              ) : (
                <p className="mt-1 text-xs text-slate-500">
                  {audioFileName
                    ? `Archivo preparado: ${audioFileName}`
                    : "Inicia una grabación de la sesión o sube un archivo de audio (.webm, .mp3, .wav, .m4a)."}
                </p>
              )}
            </div>
          </div>

          {/* Botones de control */}
          <div className="flex flex-wrap items-center gap-2.5">
            {phase === "idle" && (
              <>
                <button
                  type="button"
                  onClick={() => void startRecording()}
                  className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800"
                >
                  <Mic className="h-4 w-4" />
                  Iniciar grabación
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                >
                  <Upload className="h-4 w-4" />
                  Subir audio
                </button>
                <button
                  type="button"
                  onClick={onStartManualBlank}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-200"
                >
                  Abrir borrador manual
                </button>
              </>
            )}

            {phase === "recording" && (
              <>
                <button
                  type="button"
                  onClick={pauseRecording}
                  className="inline-flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-800 transition hover:bg-amber-100"
                >
                  <Pause className="h-4 w-4" />
                  Pausar
                </button>
                <button
                  type="button"
                  onClick={stopRecording}
                  className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-700"
                >
                  <Square className="h-4 w-4" />
                  Detener
                </button>
              </>
            )}

            {phase === "paused" && (
              <>
                <button
                  type="button"
                  onClick={resumeRecording}
                  className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800"
                >
                  <Play className="h-4 w-4" />
                  Reanudar
                </button>
                <button
                  type="button"
                  onClick={stopRecording}
                  className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-700"
                >
                  <Square className="h-4 w-4" />
                  Finalizar
                </button>
              </>
            )}

            {phase === "ready" && (
              <>
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={resetCurrentAudio}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                >
                  <RotateCcw className="h-4 w-4" />
                  Descartar
                </button>
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={() => void handleProcessAudio()}
                  className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 disabled:opacity-60"
                >
                  {isProcessing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  {isProcessing
                    ? "Procesando sesión..."
                    : "Transcribir y prellenar borrador"}
                </button>
              </>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,video/webm,.webm,.mp3,.wav,.m4a,.ogg"
            onChange={(e) => void handleFileSelected(e)}
            className="hidden"
          />
        </div>

        {/* Reproductor previo */}
        {previewUrl && phase === "ready" && (
          <div className="mt-4 rounded-xl border border-slate-200 bg-white p-3">
            <p className="mb-2 text-xs font-medium text-slate-600">
              Vista previa del audio capturado
            </p>
            <audio controls src={previewUrl} className="w-full" />
          </div>
        )}

        {/* Estado de procesamiento */}
        {isProcessing && (
          <div className="mt-4 flex items-center gap-3 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-900">
            <Loader2 className="h-5 w-5 shrink-0 animate-spin text-teal-700" />
            <div>
              <p className="font-medium">{processingStage}</p>
              <p className="text-xs text-teal-700">
                El resultado se entregará siempre como borrador pendiente de revisión humana.
              </p>
            </div>
          </div>
        )}

        {/* Error */}
        {errorMessage && (
          <div className="mt-4 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <p>{errorMessage}</p>
          </div>
        )}
      </div>
    </div>
  );
}
