import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import {
  ProcessedSessionDraftSchema,
  SessionTypeSchema,
} from "@/lib/schemas/clinical-record";
import {
  transcribeClinicalAudio,
  TranscriptionServiceError,
} from "@/lib/server/assemblyai";
import { ServerConfigError } from "@/lib/server/env";
import {
  applySpeakerRolesToUtterances,
  ClinicalExtractionError,
  extractSesionIndividualFromTranscript,
  extractValoracionInicialFromTranscript,
} from "@/lib/server/gemini";

const MAX_AUDIO_BYTES = 100 * 1024 * 1024; // 100 MB

const ALLOWED_MIME_PREFIXES = [
  "audio/",
  "video/webm",
  "video/mp4",
  "application/octet-stream",
];

function isAllowedAudioMime(mimeType: string): boolean {
  if (!mimeType) return true;
  const normalized = mimeType.toLowerCase();
  return ALLOWED_MIME_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return NextResponse.json(
        {
          error:
            "El cuerpo de la solicitud debe ser multipart/form-data con los campos 'audio' y 'sessionType'.",
        },
        { status: 400 }
      );
    }

    const sessionTypeRaw = formData.get("sessionType");
    const sessionTypeParsed = SessionTypeSchema.safeParse(sessionTypeRaw);
    if (!sessionTypeParsed.success) {
      return NextResponse.json(
        {
          error:
            "sessionType inválido. Debe ser 'valoracion_inicial' o 'sesion_individual'.",
          details: sessionTypeParsed.error.issues,
        },
        { status: 400 }
      );
    }

    const audioEntry = formData.get("audio");
    if (!(audioEntry instanceof File)) {
      return NextResponse.json(
        { error: "Debe adjuntar un archivo en el campo 'audio'." },
        { status: 400 }
      );
    }

    if (audioEntry.size === 0) {
      return NextResponse.json(
        { error: "El archivo de audio adjunto está vacío." },
        { status: 400 }
      );
    }

    if (audioEntry.size > MAX_AUDIO_BYTES) {
      return NextResponse.json(
        {
          error: `El archivo de audio excede el límite permitido de ${Math.floor(
            MAX_AUDIO_BYTES / (1024 * 1024)
          )} MB.`,
        },
        { status: 413 }
      );
    }

    if (!isAllowedAudioMime(audioEntry.type)) {
      return NextResponse.json(
        {
          error: `Tipo MIME no soportado (${audioEntry.type}). Envía un formato de audio válido (webm, mp3, wav, m4a, ogg).`,
        },
        { status: 415 }
      );
    }

    const audioBuffer = Buffer.from(await audioEntry.arrayBuffer());
    const transcription = await transcribeClinicalAudio(audioBuffer);
    const sessionType = sessionTypeParsed.data;
    const draftId = `draft_${randomUUID()}`;
    const createdAt = new Date().toISOString();

    if (sessionType === "valoracion_inicial") {
      const extraction = await extractValoracionInicialFromTranscript(
        transcription.utterances
      );
      const labeledUtterances = applySpeakerRolesToUtterances(
        transcription.utterances,
        extraction.speakerRoles
      );

      const draft = ProcessedSessionDraftSchema.parse({
        draftId,
        status: "draft_pending_review",
        sessionType: "valoracion_inicial",
        createdAt,
        transcript: {
          id: transcription.transcriptId,
          languageCode: transcription.languageCode,
          audioDurationSeconds: transcription.audioDurationSeconds,
          fullText: transcription.fullText,
          speakerRoles: extraction.speakerRoles,
          utterances: labeledUtterances,
        },
        valoracionInicial: extraction.valoracionInicial,
        informeValoracion: extraction.informeValoracion,
        alertasClinicas: extraction.alertasClinicas,
      });

      return NextResponse.json(draft, {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      });
    }

    const extraction = await extractSesionIndividualFromTranscript(
      transcription.utterances
    );
    const labeledUtterances = applySpeakerRolesToUtterances(
      transcription.utterances,
      extraction.speakerRoles
    );

    const draft = ProcessedSessionDraftSchema.parse({
      draftId,
      status: "draft_pending_review",
      sessionType: "sesion_individual",
      createdAt,
      transcript: {
        id: transcription.transcriptId,
        languageCode: transcription.languageCode,
        audioDurationSeconds: transcription.audioDurationSeconds,
        fullText: transcription.fullText,
        speakerRoles: extraction.speakerRoles,
        utterances: labeledUtterances,
      },
      registroSesiones: {
        sesiones: [extraction.sesionIndividual],
        evolucionProceso: extraction.evolucionProceso,
        recomendacionesGenerales: extraction.recomendacionesGenerales,
      },
      alertasClinicas: extraction.alertasClinicas,
    });

    return NextResponse.json(draft, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof ServerConfigError) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (
      error instanceof TranscriptionServiceError ||
      error instanceof ClinicalExtractionError
    ) {
      return NextResponse.json({ error: error.message }, { status: 502 });
    }
    return NextResponse.json(
      {
        error:
          "Ocurrió un error interno inesperado al procesar la sesión clínica.",
      },
      { status: 500 }
    );
  }
}
