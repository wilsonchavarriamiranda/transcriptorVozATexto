import "server-only";
import { AssemblyAI } from "assemblyai";
import { getAssemblyAiApiKey } from "./env";

export interface RawUtterance {
  speakerLabel: string;
  text: string;
  startMs: number;
  endMs: number;
  confidence: number | null;
}

export interface TranscriptionResult {
  transcriptId: string;
  languageCode: string;
  audioDurationSeconds: number | null;
  fullText: string;
  utterances: RawUtterance[];
}

export class TranscriptionServiceError extends Error {
  constructor(message: string, public readonly cause?: unknown) {
    super(message);
    this.name = "TranscriptionServiceError";
  }
}

/**
 * Sube un archivo de audio a AssemblyAI y lo transcribe con diarización de hablantes
 * usando estrictamente: speech_models: ["universal-2"], speaker_labels: true, language_code: "es".
 */
export async function transcribeClinicalAudio(
  audioBuffer: Buffer
): Promise<TranscriptionResult> {
  if (!audioBuffer || audioBuffer.byteLength === 0) {
    throw new TranscriptionServiceError("El archivo de audio está vacío.");
  }

  const client = new AssemblyAI({
    apiKey: getAssemblyAiApiKey(),
  });

  try {
    const uploadUrl = await client.files.upload(audioBuffer);

    const transcript = await client.transcripts.transcribe({
      audio_url: uploadUrl,
      speech_models: ["universal-2"],
      speaker_labels: true,
      language_code: "es",
    });

    if (transcript.status === "error") {
      throw new TranscriptionServiceError(
        `AssemblyAI devolvió un error en la transcripción: ${transcript.error ?? "Error desconocido"}`
      );
    }

    const fullText = (transcript.text ?? "").trim();
    if (!fullText) {
      throw new TranscriptionServiceError(
        "La transcripción resultó vacía. Verifica que el audio contenga voz audible en español."
      );
    }

    const rawUtterances: RawUtterance[] =
      transcript.utterances && transcript.utterances.length > 0
        ? transcript.utterances.map((u) => ({
            speakerLabel: u.speaker || "A",
            text: u.text.trim(),
            startMs: u.start,
            endMs: u.end,
            confidence: typeof u.confidence === "number" ? u.confidence : null,
          }))
        : [
            {
              speakerLabel: "A",
              text: fullText,
              startMs: 0,
              endMs: (transcript.audio_duration ?? 0) * 1000,
              confidence:
                typeof transcript.confidence === "number"
                  ? transcript.confidence
                  : null,
            },
          ];

    return {
      transcriptId: transcript.id,
      languageCode: transcript.language_code ?? "es",
      audioDurationSeconds:
        typeof transcript.audio_duration === "number"
          ? transcript.audio_duration
          : null,
      fullText,
      utterances: rawUtterances,
    };
  } catch (error) {
    if (error instanceof TranscriptionServiceError) {
      throw error;
    }
    throw new TranscriptionServiceError(
      "Error al comunicarse con AssemblyAI para transcribir el audio.",
      error
    );
  }
}
