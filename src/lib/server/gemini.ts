import "server-only";
import { GoogleGenAI } from "@google/genai";
import {
  GeminiSesionIndividualExtractionSchema,
  GeminiValoracionExtractionSchema,
  type GeminiSesionIndividualExtraction,
  type GeminiValoracionExtraction,
  type SessionType,
  type SpeakerRole,
  type SpeakerRoleMapping,
  type TranscriptUtterance,
} from "@/lib/schemas/clinical-record";
import type { RawUtterance } from "./assemblyai";
import { getGeminiApiKey, getGeminiModel } from "./env";
import {
  GEMINI_SESION_INDIVIDUAL_RESPONSE_SCHEMA,
  GEMINI_VALORACION_RESPONSE_SCHEMA,
} from "./gemini-schemas";

const FALLBACK_GEMINI_MODEL = "gemini-3.5-flash-lite";

export class ClinicalExtractionError extends Error {
  constructor(message: string, public readonly cause?: unknown) {
    super(message);
    this.name = "ClinicalExtractionError";
  }
}

const CLINICAL_SYSTEM_INSTRUCTION = `
Eres un asistente de documentación clínica psicológica especializado en adicciones y salud mental en español (Costa Rica / Latinoamérica).
Tu única tarea es estructurar un BORRADOR para revisión humana obligatoria a partir de la transcripción diarizada de una sesión clínica.

REGLAS ESTRICTAS E INQUEBRANTABLES (CERO ALUCINACIONES):
1. NO INVENTES, NO SUPONGAS NI EXTRAPOLES NINGÚN DATO que no haya sido dicho explícitamente en la transcripción.
2. En cualquier campo de texto que NO haya sido mencionado en la transcripción, escribe exactamente: "No refiere".
3. En cualquier casilla booleana de sustancias, experiencias adversas o estados de ánimo que NO haya sido mencionada o confirmada, devuelve false.
4. En preguntas cerradas tri-estado (haEstadoInternadoOtrasVeces, seInternoVoluntariamente, haIdoAGrupos12Pasos), devuelve true solo si dijo Sí, false solo si dijo No, y null si no se preguntó ni mencionó.
5. En listas (factoresRiesgo, factoresProtectores, recomendacionesGenerales), devuelve [] si no se mencionaron elementos.
6. En campos de alertas clínicas/riesgo, fechas, número de expediente, ficha de identificación, número de sesión o sustancia de mayor consumo que NO se hayan mencionado explícitamente, devuelve null.
7. En "actitudGeneralExamenMental" NO inventes apariencia física ni contacto visual si no se verbaliza en el audio; describe únicamente aspectos observables en el discurso (coherencia, disposición verbal, insight expresado, afecto verbalizado) o usa "No refiere".
8. Infiere el rol de cada hablante presente en la transcripción ("Terapeuta", "Paciente", "Otro") basándote en quién entrevista/guía y quién relata su historia clínica.
9. Redacta con lenguaje clínico objetivo, profesional, respetuoso y en tercera persona cuando corresponda a notas técnicas.
`.trim();

function formatTranscriptForPrompt(utterances: RawUtterance[]): string {
  return utterances
    .map((u, idx) => {
      const sec = Math.floor(u.startMs / 1000);
      const mins = String(Math.floor(sec / 60)).padStart(2, "0");
      const remSec = String(sec % 60).padStart(2, "0");
      return `[${idx + 1}] (${mins}:${remSec}) Hablante ${u.speakerLabel}: ${u.text}`;
    })
    .join("\n");
}

export function applySpeakerRolesToUtterances(
  utterances: RawUtterance[],
  speakerRoles: SpeakerRoleMapping[]
): TranscriptUtterance[] {
  const roleMap = new Map<string, SpeakerRole>();
  for (const mapping of speakerRoles) {
    roleMap.set(mapping.speakerLabel.trim().toUpperCase(), mapping.role);
  }

  return utterances.map((u) => ({
    speakerLabel: u.speakerLabel,
    role: roleMap.get(u.speakerLabel.trim().toUpperCase()) ?? "Otro",
    text: u.text,
    startMs: u.startMs,
    endMs: u.endMs,
    confidence: u.confidence,
  }));
}

async function runGeminiExtraction(
  sessionType: SessionType,
  utterances: RawUtterance[]
): Promise<unknown> {
  const ai = new GoogleGenAI({ apiKey: getGeminiApiKey() });
  const formattedTranscript = formatTranscriptForPrompt(utterances);
  const uniqueSpeakers = Array.from(
    new Set(utterances.map((u) => u.speakerLabel))
  ).join(", ");

  const taskPrompt =
    sessionType === "valoracion_inicial"
      ? `Tipo de sesión: VALORACIÓN INICIAL DE PSICOLOGÍA (Sección 1: Valoración Inicial Psicología + borrador de Sección 2: Informe de Valoración).
Hablantes detectados en audio: ${uniqueSpeakers}.

Analiza la siguiente transcripción diarizada, infiere el rol de cada hablante y completa estrictamente el JSON del esquema sin inventar información:

--- TRANSCRIPCIÓN ---
${formattedTranscript}
--- FIN DE TRANSCRIPCIÓN ---`
      : `Tipo de sesión: SESIÓN INDIVIDUAL DE SEGUIMIENTO (Sección 3: Registro de Sesiones Individuales + borrador de evolución y recomendaciones generales).
Hablantes detectados en audio: ${uniqueSpeakers}.

Analiza la siguiente transcripción diarizada, infiere el rol de cada hablante y completa estrictamente el JSON del esquema sin inventar información:

--- TRANSCRIPCIÓN ---
${formattedTranscript}
--- FIN DE TRANSCRIPCIÓN ---`;

  const responseSchema =
    sessionType === "valoracion_inicial"
      ? GEMINI_VALORACION_RESPONSE_SCHEMA
      : GEMINI_SESION_INDIVIDUAL_RESPONSE_SCHEMA;

  const primaryModel = getGeminiModel();

  const callModel = async (modelName: string) =>
    ai.models.generateContent({
      model: modelName,
      contents: taskPrompt,
      config: {
        systemInstruction: CLINICAL_SYSTEM_INSTRUCTION,
        temperature: 0.1,
        responseMimeType: "application/json",
        responseSchema,
      },
    });

  try {
    let response;
    try {
      response = await callModel(primaryModel);
    } catch (firstError) {
      const msg =
        firstError instanceof Error ? firstError.message : String(firstError);
      if (
        primaryModel !== FALLBACK_GEMINI_MODEL &&
        (msg.includes("NOT_FOUND") || msg.includes("404"))
      ) {
        response = await callModel(FALLBACK_GEMINI_MODEL);
      } else {
        throw firstError;
      }
    }

    const rawText = response.text?.trim();
    if (!rawText) {
      throw new ClinicalExtractionError(
        "Gemini devolvió una respuesta vacía al estructurar la nota clínica."
      );
    }

    return JSON.parse(rawText) as unknown;
  } catch (error) {
    if (error instanceof ClinicalExtractionError) {
      throw error;
    }
    const detail = error instanceof Error ? error.message : "Error desconocido";
    console.error("[Gemini clinical extraction error]", error);
    throw new ClinicalExtractionError(
      `Error al extraer la estructura clínica con Gemini (${primaryModel}): ${detail}`,
      error
    );
  }
}

export async function extractValoracionInicialFromTranscript(
  utterances: RawUtterance[]
): Promise<GeminiValoracionExtraction> {
  const rawJson = await runGeminiExtraction("valoracion_inicial", utterances);
  const parsed = GeminiValoracionExtractionSchema.safeParse(rawJson);

  if (!parsed.success) {
    throw new ClinicalExtractionError(
      `La salida de Gemini no cumplió con el esquema Zod de Valoración Inicial: ${parsed.error.issues
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join("; ")}`,
      parsed.error
    );
  }

  return parsed.data;
}

export async function extractSesionIndividualFromTranscript(
  utterances: RawUtterance[]
): Promise<GeminiSesionIndividualExtraction> {
  const rawJson = await runGeminiExtraction("sesion_individual", utterances);
  const parsed = GeminiSesionIndividualExtractionSchema.safeParse(rawJson);

  if (!parsed.success) {
    throw new ClinicalExtractionError(
      `La salida de Gemini no cumplió con el esquema Zod de Sesión Individual: ${parsed.error.issues
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join("; ")}`,
      parsed.error
    );
  }

  return parsed.data;
}
