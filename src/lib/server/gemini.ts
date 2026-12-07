import "server-only";
import { GoogleGenAI } from "@google/genai";
import {
  cleanClinicalText,
  cleanNullableClinicalText,
  GeminiSesionIndividualExtractionSchema,
  GeminiValoracionExtractionSchema,
  InformeValoracionSchema,
  type AlertasClinicas,
  type GeminiSesionIndividualExtraction,
  type GeminiValoracionExtraction,
  type InformeValoracion,
  type ItemConExplicacion,
  type SesionIndividualEntry,
  type SessionType,
  type SpeakerRole,
  type SpeakerRoleMapping,
  type TranscriptUtterance,
  type ValoracionInicial,
} from "@/lib/schemas/clinical-record";
import type { RawUtterance } from "./assemblyai";
import { getGeminiApiKey, getGeminiModel } from "./env";
import {
  GEMINI_INFORME_ONLY_RESPONSE_SCHEMA,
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
Tu tarea es estructurar un BORRADOR CLÍNICO DE ALTA CALIDAD para revisión humana obligatoria a partir de la transcripción diarizada de una sesión clínica.

REGLAS ESTRICTAS (CERO ALUCINACIONES + SÍNTESIS CLÍNICA INTELIGENTE):
1. DATOS FÁCTICOS (NO INVENTAR): Nunca inventes fechas, nombres, cédulas, teléfonos, direcciones, diagnósticos médicos ni hechos que no se desprendan de la conversación.
2. CAMPOS SIN INFORMACIÓN = CADENA VACÍA "": En cualquier campo de texto que NO haya sido mencionado o no tenga sustento en la transcripción, devuelve SIEMPRE cadena vacía "". NUNCA escribas "No refiere", "No se menciona", "No especificado" ni "N/A".
3. CASILLAS BOOLEANAS: En sustancias, experiencias adversas o estados de ánimo que NO hayan sido mencionados ni confirmados en el diálogo, devuelve false y explique: "".
4. PREGUNTAS CERRADAS TRI-ESTADO (haEstadoInternadoOtrasVeces, seInternoVoluntariamente, haIdoAGrupos12Pasos): devuelve true solo si dijo Sí, false solo si dijo No, y null si no se preguntó ni mencionó.
5. LISTAS (factoresRiesgo, factoresProtectores, recomendacionesGenerales): devuelve [] solo si no se puede identificar ningún elemento a partir de la entrevista.
6. CAMPOS NULLABLE: En alertas clínicas/riesgo, fechas, número de expediente, ficha de identificación, número de sesión o sustancia de mayor consumo que NO se hayan mencionado explícitamente, devuelve null.
7. INTERPRETACIÓN Y SÍNTESIS CLÍNICA ACTIVA (MUY IMPORTANTE):
   - En la Sección 1 (Valoración Inicial), además de extraer respuestas directas, si el paciente relató información relevante de forma espontánea en otro momento de la entrevista (por ejemplo, historia de vida, consumo, red de apoyo, conflictos, función del consumo, estados de ánimo, experiencias adversas), intégrala en el campo correspondiente.
   - En la Sección 2 (Informe de Valoración), INTERPRETA, INTEGRA Y REDACTA activamente con lenguaje clínico profesional (tercera persona, claro y humano) basándote en todo lo dicho en la entrevista:
     * "historiaVida": redacta un relato integrado y cronológico de infancia, familia, adolescencia, hitos vitales y adultez a partir de todo lo compartido.
     * "historiaConsumo": sintetiza la trayectoria completa de consumo (inicio, sustancias, evolución, abstinencia, recaídas, consecuencias, tratamientos previos).
     * "patronesConsumo" (inicio, actual, reaccion): sintetiza cómo inició, cómo es/era su consumo reciente y qué reacciones físicas/emocionales produce el consumo o la abstinencia.
     * "actitudGeneralExamenMental": describe únicamente aspectos observables en el discurso (disposición, coherencia, afecto verbalizado, conciencia del problema/insight); NO inventes apariencia física ni contacto visual si no se verbalizan.
     * "factoresRiesgo" y "factoresProtectores": extrae e interpreta factores clínicos concretos y bien redactados presentes en el relato del paciente.
     * "impresionDiagnostica": redacta una impresión diagnóstica preliminar y orientativa basada en el consumo y sintomatología referidos, dejando claro su carácter preliminar sujeto a validación profesional.
     * "impresionMotivacional": identifica la etapa motivacional de cambio (Prochaska y DiClemente) según su discurso, conciencia de problema y metas.
8. ROLES DE HABLANTES: Infiere el rol de cada hablante presente ("Terapeuta", "Paciente", "Otro") basándote en quién entrevista/guía y quién relata su historia clínica.
9. ESTILO: Redacta con lenguaje clínico objetivo, empático, profesional y fácil de leer para un ser humano.
`.trim();

function cleanItem(item: ItemConExplicacion): ItemConExplicacion {
  const explique = cleanClinicalText(item.explique);
  return {
    presente: item.presente,
    explique,
  };
}

function sanitizeAlertas(alertas: AlertasClinicas): AlertasClinicas {
  return {
    ideacionSuicida: cleanNullableClinicalText(alertas.ideacionSuicida),
    riesgoAutolesion: cleanNullableClinicalText(alertas.riesgoAutolesion),
    violenciaORiesgoTerceros: cleanNullableClinicalText(
      alertas.violenciaORiesgoTerceros
    ),
    sintomasAbstinenciaAguda: cleanNullableClinicalText(
      alertas.sintomasAbstinenciaAguda
    ),
    otrasAlertas: cleanNullableClinicalText(alertas.otrasAlertas),
  };
}

function sanitizeValoracionInicial(data: ValoracionInicial): ValoracionInicial {
  const eai = data.entrevistaValoracion.experienciasAdversasInfancia;
  const mood = data.entrevistaValoracion.estadosAnimoFrecuentes;

  return {
    encabezado: {
      fechaIngreso: cleanNullableClinicalText(data.encabezado.fechaIngreso),
      fechaValoracion: cleanNullableClinicalText(
        data.encabezado.fechaValoracion
      ),
      numeroExpediente: cleanNullableClinicalText(
        data.encabezado.numeroExpediente
      ),
    },
    fichaIdentificacion: {
      nombre: cleanNullableClinicalText(data.fichaIdentificacion.nombre),
      cedula: cleanNullableClinicalText(data.fichaIdentificacion.cedula),
      nacionalidad: cleanNullableClinicalText(
        data.fichaIdentificacion.nacionalidad
      ),
      edad: cleanNullableClinicalText(data.fichaIdentificacion.edad),
      sexo: cleanNullableClinicalText(data.fichaIdentificacion.sexo),
      fechaNacimiento: cleanNullableClinicalText(
        data.fichaIdentificacion.fechaNacimiento
      ),
      estadoCivil: data.fichaIdentificacion.estadoCivil,
      estadoCivilOtro: cleanNullableClinicalText(
        data.fichaIdentificacion.estadoCivilOtro
      ),
      escolaridad: cleanNullableClinicalText(
        data.fichaIdentificacion.escolaridad
      ),
      ocupacion: cleanNullableClinicalText(data.fichaIdentificacion.ocupacion),
      domicilio: cleanNullableClinicalText(data.fichaIdentificacion.domicilio),
      telefono: cleanNullableClinicalText(data.fichaIdentificacion.telefono),
      contactoEmergenciaNombre: cleanNullableClinicalText(
        data.fichaIdentificacion.contactoEmergenciaNombre
      ),
      contactoEmergenciaTelefono: cleanNullableClinicalText(
        data.fichaIdentificacion.contactoEmergenciaTelefono
      ),
    },
    antecedentesPatologicos: {
      personales: {
        medicos: cleanClinicalText(
          data.antecedentesPatologicos.personales.medicos
        ),
        psiquiatricos: cleanClinicalText(
          data.antecedentesPatologicos.personales.psiquiatricos
        ),
        sociales: cleanClinicalText(
          data.antecedentesPatologicos.personales.sociales
        ),
        sustanciasConsumidas: {
          ...data.antecedentesPatologicos.personales.sustanciasConsumidas,
          otrosDetalle: cleanClinicalText(
            data.antecedentesPatologicos.personales.sustanciasConsumidas
              .otrosDetalle
          ),
        },
      },
      familiares: {
        medicos: cleanClinicalText(
          data.antecedentesPatologicos.familiares.medicos
        ),
        psiquiatricos: cleanClinicalText(
          data.antecedentesPatologicos.familiares.psiquiatricos
        ),
        sociales: cleanClinicalText(
          data.antecedentesPatologicos.familiares.sociales
        ),
      },
    },
    motivoConsulta: cleanClinicalText(data.motivoConsulta),
    entrevistaValoracion: {
      haEstadoInternadoOtrasVeces:
        data.entrevistaValoracion.haEstadoInternadoOtrasVeces,
      numeroInternamientosPrevios: cleanNullableClinicalText(
        data.entrevistaValoracion.numeroInternamientosPrevios
      ),
      seInternoVoluntariamente:
        data.entrevistaValoracion.seInternoVoluntariamente,
      razonInternamiento: cleanClinicalText(
        data.entrevistaValoracion.razonInternamiento
      ),
      haIdoAGrupos12Pasos: data.entrevistaValoracion.haIdoAGrupos12Pasos,
      tiempoAsistencia12Pasos: cleanNullableClinicalText(
        data.entrevistaValoracion.tiempoAsistencia12Pasos
      ),
      cualesGrupos12Pasos: cleanClinicalText(
        data.entrevistaValoracion.cualesGrupos12Pasos
      ),
      lapsoMasLargoSinConsumir: cleanClinicalText(
        data.entrevistaValoracion.lapsoMasLargoSinConsumir
      ),
      queLlevoARecaer: cleanClinicalText(
        data.entrevistaValoracion.queLlevoARecaer
      ),
      edadInicioConsumo: cleanClinicalText(
        data.entrevistaValoracion.edadInicioConsumo
      ),
      razonPrincipalInicio: cleanClinicalText(
        data.entrevistaValoracion.razonPrincipalInicio
      ),
      edadConsumoProblemaYContexto: cleanClinicalText(
        data.entrevistaValoracion.edadConsumoProblemaYContexto
      ),
      experienciasAdversasInfancia: {
        agresionViolenciaIntrafamiliar: cleanItem(
          eai.agresionViolenciaIntrafamiliar
        ),
        carenciaAfectiva: cleanItem(eai.carenciaAfectiva),
        abusoSexualOViolacion: cleanItem(eai.abusoSexualOViolacion),
        carenciaEconomica: cleanItem(eai.carenciaEconomica),
        ambienteConsumo: cleanItem(eai.ambienteConsumo),
        abandono: cleanItem(eai.abandono),
        problemasJudiciales: cleanItem(eai.problemasJudiciales),
        fallecimientos: cleanItem(eai.fallecimientos),
        accidentes: cleanItem(eai.accidentes),
        bullying: cleanItem(eai.bullying),
      },
      estadosAnimoFrecuentes: {
        ansiedadAtaquesPanico: cleanItem(mood.ansiedadAtaquesPanico),
        bienestar: cleanItem(mood.bienestar),
        culpa: cleanItem(mood.culpa),
        depresion: cleanItem(mood.depresion),
        enojo: cleanItem(mood.enojo),
        estadosCambiantes: cleanItem(mood.estadosCambiantes),
        resentimiento: cleanItem(mood.resentimiento),
        verguenza: cleanItem(mood.verguenza),
      },
      problemasPorConsumo: cleanClinicalText(
        data.entrevistaValoracion.problemasPorConsumo
      ),
      dificultadDormir: cleanClinicalText(
        data.entrevistaValoracion.dificultadDormir
      ),
      padecePesadillas: cleanClinicalText(
        data.entrevistaValoracion.padecePesadillas
      ),
      dificultadSocializar: cleanClinicalText(
        data.entrevistaValoracion.dificultadSocializar
      ),
      redDeApoyo: cleanClinicalText(data.entrevistaValoracion.redDeApoyo),
      conflictoFamiliarOParejaActual: cleanClinicalText(
        data.entrevistaValoracion.conflictoFamiliarOParejaActual
      ),
      funcionDelConsumo: cleanClinicalText(
        data.entrevistaValoracion.funcionDelConsumo
      ),
      consideraNecesitaAyuda: cleanClinicalText(
        data.entrevistaValoracion.consideraNecesitaAyuda
      ),
      metaPrincipalActual: cleanClinicalText(
        data.entrevistaValoracion.metaPrincipalActual
      ),
    },
  };
}

function sanitizeInformeValoracion(data: InformeValoracion): InformeValoracion {
  return {
    historiaVida: cleanClinicalText(data.historiaVida),
    historiaConsumo: cleanClinicalText(data.historiaConsumo),
    patronesConsumo: {
      inicio: cleanClinicalText(data.patronesConsumo.inicio),
      actual: cleanClinicalText(data.patronesConsumo.actual),
      reaccion: cleanClinicalText(data.patronesConsumo.reaccion),
    },
    actitudGeneralExamenMental: cleanClinicalText(
      data.actitudGeneralExamenMental
    ),
    factoresRiesgo: data.factoresRiesgo
      .map((item) => cleanClinicalText(item))
      .filter((item) => item.length > 0),
    factoresProtectores: data.factoresProtectores
      .map((item) => cleanClinicalText(item))
      .filter((item) => item.length > 0),
    impresionDiagnostica: cleanClinicalText(data.impresionDiagnostica),
    impresionMotivacional: cleanClinicalText(data.impresionMotivacional),
  };
}

function sanitizeSesionIndividual(
  entry: SesionIndividualEntry
): SesionIndividualEntry {
  return {
    numeroSesion: cleanNullableClinicalText(entry.numeroSesion),
    fecha: cleanNullableClinicalText(entry.fecha),
    temasTrabajados: cleanClinicalText(entry.temasTrabajados),
    observaciones: cleanClinicalText(entry.observaciones),
    recomendaciones: cleanClinicalText(entry.recomendaciones),
  };
}

function formatTranscriptForPrompt(
  utterances: Array<Pick<RawUtterance, "speakerLabel" | "text" | "startMs"> & { role?: SpeakerRole }>
): string {
  return utterances
    .map((u, idx) => {
      const sec = Math.floor(u.startMs / 1000);
      const mins = String(Math.floor(sec / 60)).padStart(2, "0");
      const remSec = String(sec % 60).padStart(2, "0");
      const speakerTag = u.role
        ? `${u.role} (Hablante ${u.speakerLabel})`
        : `Hablante ${u.speakerLabel}`;
      return `[${idx + 1}] (${mins}:${remSec}) ${speakerTag}: ${u.text}`;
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

async function generateStructuredJson(params: {
  prompt: string;
  responseSchema: Parameters<GoogleGenAI["models"]["generateContent"]>[0]["config"] extends {
    responseSchema?: infer S;
  }
    ? S
    : unknown;
  temperature?: number;
}): Promise<unknown> {
  const ai = new GoogleGenAI({ apiKey: getGeminiApiKey() });
  const primaryModel = getGeminiModel();

  const callModel = async (modelName: string) =>
    ai.models.generateContent({
      model: modelName,
      contents: params.prompt,
      config: {
        systemInstruction: CLINICAL_SYSTEM_INSTRUCTION,
        temperature: params.temperature ?? 0.2,
        responseMimeType: "application/json",
        responseSchema: params.responseSchema,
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

async function runGeminiExtraction(
  sessionType: SessionType,
  utterances: RawUtterance[]
): Promise<unknown> {
  const formattedTranscript = formatTranscriptForPrompt(utterances);
  const uniqueSpeakers = Array.from(
    new Set(utterances.map((u) => u.speakerLabel))
  ).join(", ");

  const taskPrompt =
    sessionType === "valoracion_inicial"
      ? `Tipo de sesión: VALORACIÓN INICIAL DE PSICOLOGÍA (Sección 1: Valoración Inicial Psicología + Sección 2: Informe de Valoración interpretado y redactado clínicamente).
Hablantes detectados en audio: ${uniqueSpeakers}.

INSTRUCCIONES:
- Infiere el rol de cada hablante.
- Completa la Sección 1 (valoracionInicial) con precisión; deja cadena vacía "" en campos de texto no mencionados (NUNCA escribas "No refiere").
- Interpreta e integra TODA la entrevista para redactar de forma completa, clara y profesional la Sección 2 (informeValoracion): historiaVida, historiaConsumo, patronesConsumo (inicio, actual, reaccion), actitudGeneralExamenMental (solo desde el discurso), factoresRiesgo, factoresProtectores, impresionDiagnostica (preliminar) e impresionMotivacional.

--- TRANSCRIPCIÓN ---
${formattedTranscript}
--- FIN DE TRANSCRIPCIÓN ---`
      : `Tipo de sesión: SESIÓN INDIVIDUAL DE SEGUIMIENTO (Sección 3: Registro de Sesiones Individuales + borrador de evolución y recomendaciones generales).
Hablantes detectados en audio: ${uniqueSpeakers}.

Analiza la siguiente transcripción diarizada, infiere el rol de cada hablante y completa el JSON del esquema sin inventar datos. Deja cadena vacía "" en cualquier campo de texto que no tenga información (NUNCA escribas "No refiere"):

--- TRANSCRIPCIÓN ---
${formattedTranscript}
--- FIN DE TRANSCRIPCIÓN ---`;

  const responseSchema =
    sessionType === "valoracion_inicial"
      ? GEMINI_VALORACION_RESPONSE_SCHEMA
      : GEMINI_SESION_INDIVIDUAL_RESPONSE_SCHEMA;

  return generateStructuredJson({
    prompt: taskPrompt,
    responseSchema,
    temperature: 0.2,
  });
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

  return {
    speakerRoles: parsed.data.speakerRoles,
    valoracionInicial: sanitizeValoracionInicial(parsed.data.valoracionInicial),
    informeValoracion: sanitizeInformeValoracion(parsed.data.informeValoracion),
    alertasClinicas: sanitizeAlertas(parsed.data.alertasClinicas),
  };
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

  return {
    speakerRoles: parsed.data.speakerRoles,
    sesionIndividual: sanitizeSesionIndividual(parsed.data.sesionIndividual),
    evolucionProceso: cleanClinicalText(parsed.data.evolucionProceso),
    recomendacionesGenerales: parsed.data.recomendacionesGenerales
      .map((item) => cleanClinicalText(item))
      .filter((item) => item.length > 0),
    alertasClinicas: sanitizeAlertas(parsed.data.alertasClinicas),
  };
}

/**
 * Interpreta y redacta la Sección 2 (Informe de Valoración) a partir de los datos
 * capturados en Valoración Inicial y, si está disponible, la transcripción diarizada.
 */
export async function synthesizeInformeValoracion(params: {
  valoracionInicial: ValoracionInicial;
  utterances?: TranscriptUtterance[];
}): Promise<InformeValoracion> {
  const transcriptSection =
    params.utterances && params.utterances.length > 0
      ? `\n\n--- TRANSCRIPCIÓN DIARIZADA DE LA SESIÓN ---\n${formatTranscriptForPrompt(
          params.utterances
        )}\n--- FIN DE TRANSCRIPCIÓN ---`
      : "";

  const prompt = `A partir de los siguientes datos de Valoración Inicial${
    transcriptSection ? " y la transcripción de la entrevista" : ""
  }, interpreta, integra y redacta de manera profesional, clara y amigable para un profesional de psicología el borrador de la Sección 2 (Informe de Valoración):
- historiaVida (infancia, adolescencia, adultez, dinámica familiar y eventos significativos)
- historiaConsumo (inicio, sustancias, evolución, abstinencia, recaídas, internamientos)
- patronesConsumo (inicio, actual, reaccion)
- actitudGeneralExamenMental (solo desde lo evidenciado verbalmente; no inventar apariencia física)
- factoresRiesgo y factoresProtectores
- impresionDiagnostica (preliminar, sujeta a validación profesional)
- impresionMotivacional (etapa de cambio según Prochaska y DiClemente)

REGLA: No inventes hechos que no estén presentes en los datos. Si un apartado no tiene información suficiente para redactarse, devuelve cadena vacía "" (o [] en listas). NUNCA escribas "No refiere".

--- DATOS DE VALORACIÓN INICIAL (JSON) ---
${JSON.stringify(params.valoracionInicial, null, 2)}
--- FIN DE DATOS ---${transcriptSection}`;

  const rawJson = await generateStructuredJson({
    prompt,
    responseSchema: GEMINI_INFORME_ONLY_RESPONSE_SCHEMA,
    temperature: 0.25,
  });

  const parsed = InformeValoracionSchema.safeParse(rawJson);
  if (!parsed.success) {
    throw new ClinicalExtractionError(
      `La salida de Gemini no cumplió con el esquema Zod de Informe de Valoración: ${parsed.error.issues
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join("; ")}`,
      parsed.error
    );
  }

  return sanitizeInformeValoracion(parsed.data);
}
