import { z } from "zod";

export const NO_REFIERE = "No refiere" as const;

const EMPTY_PLACEHOLDER_PATTERNS = [
  /^no\s+refiere\.?$/i,
  /^no\s+se\s+refiere\.?$/i,
  /^no\s+mencionad[oa]\.?$/i,
  /^no\s+se\s+menciona\.?$/i,
  /^no\s+especificad[oa]\.?$/i,
  /^no\s+aplica\.?$/i,
  /^n\s*\/\s*a\.?$/i,
  /^sin\s+datos?\.?$/i,
];

/**
 * Convierte respuestas vacías o literales tipo "No refiere" en cadena vacía "".
 */
export function cleanClinicalText(value: string | null | undefined): string {
  const trimmed = (value ?? "").trim();
  if (!trimmed) return "";
  if (EMPTY_PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(trimmed))) {
    return "";
  }
  return value!.trim();
}

export function cleanNullableClinicalText(
  value: string | null | undefined
): string | null {
  const cleaned = cleanClinicalText(value);
  return cleaned.length > 0 ? cleaned : null;
}

export const SessionTypeSchema = z.enum([
  "valoracion_inicial",
  "sesion_individual",
]);
export type SessionType = z.infer<typeof SessionTypeSchema>;

export const RecordStatusSchema = z.enum([
  "draft_pending_review",
  "confirmed",
]);
export type RecordStatus = z.infer<typeof RecordStatusSchema>;

export const SpeakerRoleSchema = z.enum(["Terapeuta", "Paciente", "Otro"]);
export type SpeakerRole = z.infer<typeof SpeakerRoleSchema>;

export const SpeakerRoleMappingSchema = z.object({
  speakerLabel: z.string().min(1),
  role: SpeakerRoleSchema,
  rationale: z.string(),
});
export type SpeakerRoleMapping = z.infer<typeof SpeakerRoleMappingSchema>;

export const TranscriptUtteranceSchema = z.object({
  speakerLabel: z.string(),
  role: SpeakerRoleSchema,
  text: z.string(),
  startMs: z.number(),
  endMs: z.number(),
  confidence: z.number().nullable(),
});
export type TranscriptUtterance = z.infer<typeof TranscriptUtteranceSchema>;

export const EstadoCivilSchema = z.enum([
  "soltero",
  "casado",
  "divorciado",
  "otro",
]);
export type EstadoCivil = z.infer<typeof EstadoCivilSchema>;

export const SustanciaClaveSchema = z.enum([
  "alcohol",
  "alucinogenos",
  "anfetaminas",
  "cocaina",
  "codeina",
  "crack",
  "inhalantes",
  "marihuana",
  "tabaco",
  "tranquilizantes",
  "otros",
]);
export type SustanciaClave = z.infer<typeof SustanciaClaveSchema>;

export const ItemConExplicacionSchema = z.object({
  presente: z.boolean(),
  explique: z.string(),
});
export type ItemConExplicacion = z.infer<typeof ItemConExplicacionSchema>;

/**
 * SECCIÓN 1 — Tabla 1 del .docx: "Valoración Inicial Psicología" (68 filas)
 */
export const EncabezadoValoracionSchema = z.object({
  fechaIngreso: z.string().nullable(),
  fechaValoracion: z.string().nullable(),
  numeroExpediente: z.string().nullable(),
});

export const FichaIdentificacionSchema = z.object({
  nombre: z.string().nullable(),
  cedula: z.string().nullable(),
  nacionalidad: z.string().nullable(),
  edad: z.string().nullable(),
  sexo: z.string().nullable(),
  fechaNacimiento: z.string().nullable(),
  estadoCivil: EstadoCivilSchema.nullable(),
  estadoCivilOtro: z.string().nullable(),
  escolaridad: z.string().nullable(),
  ocupacion: z.string().nullable(),
  domicilio: z.string().nullable(),
  telefono: z.string().nullable(),
  contactoEmergenciaNombre: z.string().nullable(),
  contactoEmergenciaTelefono: z.string().nullable(),
});

export const SustanciasConsumidasSchema = z.object({
  alcohol: z.boolean(),
  alucinogenos: z.boolean(),
  anfetaminas: z.boolean(),
  cocaina: z.boolean(),
  codeina: z.boolean(),
  crack: z.boolean(),
  inhalantes: z.boolean(),
  marihuana: z.boolean(),
  tabaco: z.boolean(),
  tranquilizantes: z.boolean(),
  otros: z.boolean(),
  otrosDetalle: z.string(),
  sustanciaMayorConsumo: SustanciaClaveSchema.nullable(),
});

export const AntecedentesPatologicosSchema = z.object({
  personales: z.object({
    medicos: z.string(),
    psiquiatricos: z.string(),
    sociales: z.string(),
    sustanciasConsumidas: SustanciasConsumidasSchema,
  }),
  familiares: z.object({
    medicos: z.string(),
    psiquiatricos: z.string(),
    sociales: z.string(),
  }),
});

/**
 * Las 10 experiencias adversas en la infancia (filas 38 a 47 de la Tabla 1)
 */
export const ExperienciasAdversasInfanciaSchema = z.object({
  agresionViolenciaIntrafamiliar: ItemConExplicacionSchema,
  carenciaAfectiva: ItemConExplicacionSchema,
  abusoSexualOViolacion: ItemConExplicacionSchema,
  carenciaEconomica: ItemConExplicacionSchema,
  ambienteConsumo: ItemConExplicacionSchema,
  abandono: ItemConExplicacionSchema,
  problemasJudiciales: ItemConExplicacionSchema,
  fallecimientos: ItemConExplicacionSchema,
  accidentes: ItemConExplicacionSchema,
  bullying: ItemConExplicacionSchema,
});

/**
 * Los 8 estados de ánimo más frecuentes (filas 50 a 57 de la Tabla 1)
 */
export const EstadosAnimoFrecuentesSchema = z.object({
  ansiedadAtaquesPanico: ItemConExplicacionSchema,
  bienestar: ItemConExplicacionSchema,
  culpa: ItemConExplicacionSchema,
  depresion: ItemConExplicacionSchema,
  enojo: ItemConExplicacionSchema,
  estadosCambiantes: ItemConExplicacionSchema,
  resentimiento: ItemConExplicacionSchema,
  verguenza: ItemConExplicacionSchema,
});

export const EntrevistaValoracionSchema = z.object({
  haEstadoInternadoOtrasVeces: z.boolean().nullable(),
  numeroInternamientosPrevios: z.string().nullable(),
  seInternoVoluntariamente: z.boolean().nullable(),
  razonInternamiento: z.string(),
  haIdoAGrupos12Pasos: z.boolean().nullable(),
  tiempoAsistencia12Pasos: z.string().nullable(),
  cualesGrupos12Pasos: z.string(),
  lapsoMasLargoSinConsumir: z.string(),
  queLlevoARecaer: z.string(),
  edadInicioConsumo: z.string(),
  razonPrincipalInicio: z.string(),
  edadConsumoProblemaYContexto: z.string(),
  experienciasAdversasInfancia: ExperienciasAdversasInfanciaSchema,
  estadosAnimoFrecuentes: EstadosAnimoFrecuentesSchema,
  problemasPorConsumo: z.string(),
  dificultadDormir: z.string(),
  padecePesadillas: z.string(),
  dificultadSocializar: z.string(),
  redDeApoyo: z.string(),
  conflictoFamiliarOParejaActual: z.string(),
  funcionDelConsumo: z.string(),
  consideraNecesitaAyuda: z.string(),
  metaPrincipalActual: z.string(),
});

export const ValoracionInicialSchema = z.object({
  encabezado: EncabezadoValoracionSchema,
  fichaIdentificacion: FichaIdentificacionSchema,
  antecedentesPatologicos: AntecedentesPatologicosSchema,
  motivoConsulta: z.string(),
  entrevistaValoracion: EntrevistaValoracionSchema,
});
export type ValoracionInicial = z.infer<typeof ValoracionInicialSchema>;

/**
 * SECCIÓN 2 — Tabla 2 del .docx: "Informe de Valoración" (16 filas)
 */
export const PatronesConsumoSchema = z.object({
  inicio: z.string(),
  actual: z.string(),
  reaccion: z.string(),
});

export const InformeValoracionSchema = z.object({
  historiaVida: z.string(),
  historiaConsumo: z.string(),
  patronesConsumo: PatronesConsumoSchema,
  actitudGeneralExamenMental: z.string(),
  factoresRiesgo: z.array(z.string()),
  factoresProtectores: z.array(z.string()),
  impresionDiagnostica: z.string(),
  impresionMotivacional: z.string(),
});
export type InformeValoracion = z.infer<typeof InformeValoracionSchema>;

/**
 * SECCIÓN 3 — Tabla 3 del .docx: "REGISTRO DE SESIONES INDIVIDUALES" (12 filas base, ampliable)
 */
export const SesionIndividualEntrySchema = z.object({
  numeroSesion: z.string().nullable(),
  fecha: z.string().nullable(),
  temasTrabajados: z.string(),
  observaciones: z.string(),
  recomendaciones: z.string(),
});
export type SesionIndividualEntry = z.infer<typeof SesionIndividualEntrySchema>;

export const RegistroSesionesIndividualesSchema = z.object({
  sesiones: z.array(SesionIndividualEntrySchema),
  evolucionProceso: z.string(),
  recomendacionesGenerales: z.array(z.string()),
});
export type RegistroSesionesIndividuales = z.infer<
  typeof RegistroSesionesIndividualesSchema
>;

/**
 * Alertas clínicas y de riesgo: SIEMPRE null si no se mencionan en la sesión
 */
export const AlertasClinicasSchema = z.object({
  ideacionSuicida: z.string().nullable(),
  riesgoAutolesion: z.string().nullable(),
  violenciaORiesgoTerceros: z.string().nullable(),
  sintomasAbstinenciaAguda: z.string().nullable(),
  otrasAlertas: z.string().nullable(),
});
export type AlertasClinicas = z.infer<typeof AlertasClinicasSchema>;

/**
 * Salidas estructuradas de Gemini según tipo de sesión
 */
export const GeminiValoracionExtractionSchema = z.object({
  speakerRoles: z.array(SpeakerRoleMappingSchema),
  valoracionInicial: ValoracionInicialSchema,
  informeValoracion: InformeValoracionSchema,
  alertasClinicas: AlertasClinicasSchema,
});
export type GeminiValoracionExtraction = z.infer<
  typeof GeminiValoracionExtractionSchema
>;

export const GeminiSesionIndividualExtractionSchema = z.object({
  speakerRoles: z.array(SpeakerRoleMappingSchema),
  sesionIndividual: SesionIndividualEntrySchema,
  evolucionProceso: z.string(),
  recomendacionesGenerales: z.array(z.string()),
  alertasClinicas: AlertasClinicasSchema,
});
export type GeminiSesionIndividualExtraction = z.infer<
  typeof GeminiSesionIndividualExtractionSchema
>;

/**
 * Payload de borrador devuelto por POST /api/sessions/process
 * NUNCA se guarda ni exporta automáticamente: status siempre "draft_pending_review"
 */
export const ProcessedSessionDraftSchema = z.discriminatedUnion("sessionType", [
  z.object({
    draftId: z.string(),
    status: z.literal("draft_pending_review"),
    sessionType: z.literal("valoracion_inicial"),
    createdAt: z.string(),
    transcript: z.object({
      id: z.string(),
      languageCode: z.string(),
      audioDurationSeconds: z.number().nullable(),
      fullText: z.string(),
      speakerRoles: z.array(SpeakerRoleMappingSchema),
      utterances: z.array(TranscriptUtteranceSchema),
    }),
    valoracionInicial: ValoracionInicialSchema,
    informeValoracion: InformeValoracionSchema,
    alertasClinicas: AlertasClinicasSchema,
  }),
  z.object({
    draftId: z.string(),
    status: z.literal("draft_pending_review"),
    sessionType: z.literal("sesion_individual"),
    createdAt: z.string(),
    transcript: z.object({
      id: z.string(),
      languageCode: z.string(),
      audioDurationSeconds: z.number().nullable(),
      fullText: z.string(),
      speakerRoles: z.array(SpeakerRoleMappingSchema),
      utterances: z.array(TranscriptUtteranceSchema),
    }),
    registroSesiones: RegistroSesionesIndividualesSchema,
    alertasClinicas: AlertasClinicasSchema,
  }),
]);
export type ProcessedSessionDraft = z.infer<typeof ProcessedSessionDraftSchema>;

/**
 * Payload unificado del expediente clínico completo (puede tener secciones 1+2, sección 3, o las 3)
 */
export const ClinicalExpedienteDataSchema = z
  .object({
    valoracionInicial: ValoracionInicialSchema.optional(),
    informeValoracion: InformeValoracionSchema.optional(),
    registroSesiones: RegistroSesionesIndividualesSchema.optional(),
    alertasClinicas: AlertasClinicasSchema.optional(),
  })
  .refine(
    (data) =>
      Boolean(
        data.valoracionInicial ||
          data.informeValoracion ||
          data.registroSesiones
      ),
    {
      message:
        "Debe incluir al menos una sección del expediente clínico (valoracionInicial, informeValoracion o registroSesiones).",
    }
  );
export type ClinicalExpedienteData = z.infer<
  typeof ClinicalExpedienteDataSchema
>;

/**
 * Request de POST /api/sessions/confirm
 * Exige revisión humana explícita (humanReviewed: true)
 */
export const ConfirmSessionRequestSchema = z.object({
  draftId: z.string().min(1).optional(),
  sessionType: SessionTypeSchema,
  humanReviewed: z.literal(true, {
    message:
      "La revisión humana obligatoria (humanReviewed: true) es requerida para confirmar la nota clínica.",
  }),
  reviewerName: z.string().min(1).optional(),
  reviewerNotes: z.string().optional(),
  transcript: z
    .object({
      id: z.string(),
      fullText: z.string(),
      speakerRoles: z.array(SpeakerRoleMappingSchema),
      utterances: z.array(TranscriptUtteranceSchema),
    })
    .optional(),
  data: ClinicalExpedienteDataSchema,
});
export type ConfirmSessionRequest = z.infer<typeof ConfirmSessionRequestSchema>;

/**
 * Registro confirmado almacenado en repositorio (Fase 1: memoria; Fase 2: BD)
 */
export const ConfirmedClinicalRecordSchema = z.object({
  recordId: z.string(),
  draftId: z.string().nullable(),
  sessionType: SessionTypeSchema,
  status: z.literal("confirmed"),
  humanReviewed: z.literal(true),
  reviewerName: z.string().nullable(),
  reviewerNotes: z.string().nullable(),
  confirmedAt: z.string(),
  transcript: z
    .object({
      id: z.string(),
      fullText: z.string(),
      speakerRoles: z.array(SpeakerRoleMappingSchema),
      utterances: z.array(TranscriptUtteranceSchema),
    })
    .nullable(),
  data: ClinicalExpedienteDataSchema,
});
export type ConfirmedClinicalRecord = z.infer<
  typeof ConfirmedClinicalRecordSchema
>;

/**
 * Request de POST /api/sessions/export-docx
 * Permite exportar por recordId ya confirmado o enviando el expediente revisado (con humanReviewed: true)
 */
export const ExportDocxRequestSchema = z
  .object({
    recordId: z.string().min(1).optional(),
    humanReviewed: z.literal(true, {
      message:
        "No se permite exportar un borrador sin revisión humana obligatoria (humanReviewed: true).",
    }),
    fileName: z.string().min(1).max(120).optional(),
    data: ClinicalExpedienteDataSchema.optional(),
  })
  .refine((payload) => Boolean(payload.recordId || payload.data), {
    message:
      "Debe proporcionar recordId de un registro confirmado o el objeto data revisado.",
  });
export type ExportDocxRequest = z.infer<typeof ExportDocxRequestSchema>;

/**
 * Request de POST /api/sessions/synthesize-informe
 * Permite interpretar y rellenar la Sección 2 (Informe de Valoración) con IA
 * a partir de la transcripción y/o los datos ya capturados en Valoración Inicial.
 */
export const SynthesizeInformeRequestSchema = z.object({
  valoracionInicial: ValoracionInicialSchema,
  utterances: z.array(TranscriptUtteranceSchema).optional(),
});
export type SynthesizeInformeRequest = z.infer<
  typeof SynthesizeInformeRequestSchema
>;
