import "server-only";
import { Type, type Schema } from "@google/genai";

const nullableString = (description: string): Schema => ({
  type: Type.STRING,
  nullable: true,
  description,
});

const nullableBoolean = (description: string): Schema => ({
  type: Type.BOOLEAN,
  nullable: true,
  description,
});

const textField = (description: string): Schema => ({
  type: Type.STRING,
  description: `${description} Si no hay información relacionada en la transcripción, devuelve cadena vacía "" (NUNCA escribas "No refiere" ni "N/A").`,
});

const itemConExplicacionSchema = (label: string): Schema => ({
  type: Type.OBJECT,
  description: `Ítem "${label}".`,
  properties: {
    presente: {
      type: Type.BOOLEAN,
      description: `true únicamente si el paciente o terapeuta confirma explícitamente presencia de "${label}"; false si no se menciona o se niega.`,
    },
    explique: textField(
      `Explicación clínica literal o resumida de "${label}" basada solo en lo dicho.`
    ),
  },
  required: ["presente", "explique"],
});

const speakerRolesSchema: Schema = {
  type: Type.ARRAY,
  description:
    "Inferencia de rol para cada etiqueta de hablante presente en la transcripción (A, B, C, etc.).",
  items: {
    type: Type.OBJECT,
    properties: {
      speakerLabel: {
        type: Type.STRING,
        description: "Etiqueta exacta del hablante en la transcripción (ej. A, B).",
      },
      role: {
        type: Type.STRING,
        enum: ["Terapeuta", "Paciente", "Otro"],
        description: "Rol clínico inferido según el contenido del diálogo.",
      },
      rationale: {
        type: Type.STRING,
        description: "Breve justificación basada en la transcripción.",
      },
    },
    required: ["speakerLabel", "role", "rationale"],
  },
};

const alertasClinicasSchema: Schema = {
  type: Type.OBJECT,
  description:
    "Alertas clínicas o de riesgo mencionadas explícitamente. Devuelve null en cualquier alerta que NO haya sido mencionada.",
  properties: {
    ideacionSuicida: nullableString(
      "Detalle si se menciona ideación o intento suicida; null si no se menciona."
    ),
    riesgoAutolesion: nullableString(
      "Detalle si se menciona autolesión; null si no se menciona."
    ),
    violenciaORiesgoTerceros: nullableString(
      "Detalle si se menciona violencia activa o riesgo hacia terceros; null si no se menciona."
    ),
    sintomasAbstinenciaAguda: nullableString(
      "Detalle si se mencionan síntomas agudos de abstinencia física/psicológica; null si no se menciona."
    ),
    otrasAlertas: nullableString(
      "Otra alerta clínica relevante mencionada explícitamente; null si no existe."
    ),
  },
  required: [
    "ideacionSuicida",
    "riesgoAutolesion",
    "violenciaORiesgoTerceros",
    "sintomasAbstinenciaAguda",
    "otrasAlertas",
  ],
};

const valoracionInicialSchema: Schema = {
  type: Type.OBJECT,
  description:
    "Tabla 1: Valoración Inicial Psicología. Replica exactamente el expediente institucional sin inventar ningún dato.",
  properties: {
    encabezado: {
      type: Type.OBJECT,
      properties: {
        fechaIngreso: nullableString("Fecha de ingreso si se menciona; si no, null."),
        fechaValoracion: nullableString(
          "Fecha de valoración si se menciona; si no, null."
        ),
        numeroExpediente: nullableString(
          "Número de expediente si se menciona; si no, null."
        ),
      },
      required: ["fechaIngreso", "fechaValoracion", "numeroExpediente"],
    },
    fichaIdentificacion: {
      type: Type.OBJECT,
      properties: {
        nombre: nullableString("Nombre completo del paciente si se menciona; si no, null."),
        cedula: nullableString("Número de cédula si se menciona; si no, null."),
        nacionalidad: nullableString("Nacionalidad si se menciona; si no, null."),
        edad: nullableString("Edad si se menciona; si no, null."),
        sexo: nullableString("Sexo (F/M/Otro) si se menciona; si no, null."),
        fechaNacimiento: nullableString(
          "Fecha de nacimiento si se menciona; si no, null."
        ),
        estadoCivil: {
          type: Type.STRING,
          nullable: true,
          enum: ["soltero", "casado", "divorciado", "otro"],
          description: "Estado civil si se menciona explícitamente; si no, null.",
        },
        estadoCivilOtro: nullableString(
          "Detalle si estadoCivil es 'otro' (ej. unión libre, viudo); si no, null."
        ),
        escolaridad: nullableString("Escolaridad si se menciona; si no, null."),
        ocupacion: nullableString("Ocupación si se menciona; si no, null."),
        domicilio: nullableString("Domicilio si se menciona; si no, null."),
        telefono: nullableString("Teléfono del paciente si se menciona; si no, null."),
        contactoEmergenciaNombre: nullableString(
          "Nombre del contacto de emergencia si se menciona; si no, null."
        ),
        contactoEmergenciaTelefono: nullableString(
          "Teléfono del contacto de emergencia si se menciona; si no, null."
        ),
      },
      required: [
        "nombre",
        "cedula",
        "nacionalidad",
        "edad",
        "sexo",
        "fechaNacimiento",
        "estadoCivil",
        "estadoCivilOtro",
        "escolaridad",
        "ocupacion",
        "domicilio",
        "telefono",
        "contactoEmergenciaNombre",
        "contactoEmergenciaTelefono",
      ],
    },
    antecedentesPatologicos: {
      type: Type.OBJECT,
      properties: {
        personales: {
          type: Type.OBJECT,
          properties: {
            medicos: textField("Antecedentes médicos personales."),
            psiquiatricos: textField("Antecedentes psiquiátricos personales."),
            sociales: textField("Antecedentes sociales personales."),
            sustanciasConsumidas: {
              type: Type.OBJECT,
              description:
                "Marcar true solo para sustancias que el paciente refirió haber consumido en algún momento; false en caso contrario.",
              properties: {
                alcohol: { type: Type.BOOLEAN },
                alucinogenos: { type: Type.BOOLEAN },
                anfetaminas: { type: Type.BOOLEAN },
                cocaina: { type: Type.BOOLEAN },
                codeina: { type: Type.BOOLEAN },
                crack: { type: Type.BOOLEAN },
                inhalantes: { type: Type.BOOLEAN },
                marihuana: { type: Type.BOOLEAN },
                tabaco: { type: Type.BOOLEAN },
                tranquilizantes: { type: Type.BOOLEAN },
                otros: { type: Type.BOOLEAN },
                otrosDetalle: textField(
                  "Detalle de otras sustancias si 'otros' es true."
                ),
                sustanciaMayorConsumo: {
                  type: Type.STRING,
                  nullable: true,
                  enum: [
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
                  ],
                  description:
                    "Sustancia principal o de mayor consumo si se menciona; si no, null.",
                },
              },
              required: [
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
                "otrosDetalle",
                "sustanciaMayorConsumo",
              ],
            },
          },
          required: [
            "medicos",
            "psiquiatricos",
            "sociales",
            "sustanciasConsumidas",
          ],
        },
        familiares: {
          type: Type.OBJECT,
          properties: {
            medicos: textField("Antecedentes médicos familiares."),
            psiquiatricos: textField("Antecedentes psiquiátricos familiares."),
            sociales: textField(
              "Antecedentes sociales familiares (incluyendo consumo en familiares)."
            ),
          },
          required: ["medicos", "psiquiatricos", "sociales"],
        },
      },
      required: ["personales", "familiares"],
    },
    motivoConsulta: textField("Motivo de consulta expresado por el paciente."),
    entrevistaValoracion: {
      type: Type.OBJECT,
      properties: {
        haEstadoInternadoOtrasVeces: nullableBoolean(
          "true si respondió Sí, false si respondió No, null si no se preguntó o no se mencionó."
        ),
        numeroInternamientosPrevios: nullableString(
          "Número de veces de internamientos previos si se mencionó; si no, null."
        ),
        seInternoVoluntariamente: nullableBoolean(
          "true si fue voluntario, false si no lo fue, null si no se mencionó."
        ),
        razonInternamiento: textField("¿Por qué se internó?"),
        haIdoAGrupos12Pasos: nullableBoolean(
          "true si ha ido a grupos de 12 pasos (AA/NA), false si dijo que no, null si no se mencionó."
        ),
        tiempoAsistencia12Pasos: nullableString(
          "Tiempo de asistencia a grupos de 12 pasos si se mencionó; si no, null."
        ),
        cualesGrupos12Pasos: textField("¿A cuáles grupos de 12 pasos ha asistido?"),
        lapsoMasLargoSinConsumir: textField(
          "Lapso de tiempo más largo que se ha mantenido sin consumir."
        ),
        queLlevoARecaer: textField("Qué lo llevó a recaer."),
        edadInicioConsumo: textField(
          "Edad de inicio de ingestión de alcohol u otro tipo de drogas."
        ),
        razonPrincipalInicio: textField(
          "Razón principal del inicio en el consumo."
        ),
        edadConsumoProblemaYContexto: textField(
          "Edad en que el consumo se convirtió en un problema y qué estaba sucediendo."
        ),
        experienciasAdversasInfancia: {
          type: Type.OBJECT,
          properties: {
            agresionViolenciaIntrafamiliar: itemConExplicacionSchema(
              "Agresión o violencia intrafamiliar"
            ),
            carenciaAfectiva: itemConExplicacionSchema("Carencia afectiva"),
            abusoSexualOViolacion: itemConExplicacionSchema(
              "Abuso sexual o violación"
            ),
            carenciaEconomica: itemConExplicacionSchema("Carencia económica"),
            ambienteConsumo: itemConExplicacionSchema("Ambiente de consumo"),
            abandono: itemConExplicacionSchema("Abandono"),
            problemasJudiciales: itemConExplicacionSchema("Problemas judiciales"),
            fallecimientos: itemConExplicacionSchema("Fallecimientos"),
            accidentes: itemConExplicacionSchema("Accidentes"),
            bullying: itemConExplicacionSchema("Bullying"),
          },
          required: [
            "agresionViolenciaIntrafamiliar",
            "carenciaAfectiva",
            "abusoSexualOViolacion",
            "carenciaEconomica",
            "ambienteConsumo",
            "abandono",
            "problemasJudiciales",
            "fallecimientos",
            "accidentes",
            "bullying",
          ],
        },
        estadosAnimoFrecuentes: {
          type: Type.OBJECT,
          properties: {
            ansiedadAtaquesPanico: itemConExplicacionSchema(
              "Ansiedad (Ataques de pánico)"
            ),
            bienestar: itemConExplicacionSchema("Bienestar"),
            culpa: itemConExplicacionSchema("Culpa"),
            depresion: itemConExplicacionSchema("Depresión"),
            enojo: itemConExplicacionSchema("Enojo"),
            estadosCambiantes: itemConExplicacionSchema("Estados cambiantes"),
            resentimiento: itemConExplicacionSchema("Resentimiento"),
            verguenza: itemConExplicacionSchema("Vergüenza"),
          },
          required: [
            "ansiedadAtaquesPanico",
            "bienestar",
            "culpa",
            "depresion",
            "enojo",
            "estadosCambiantes",
            "resentimiento",
            "verguenza",
          ],
        },
        problemasPorConsumo: textField(
          "Problemas por consumo a nivel familiar, de pareja, laboral, social, judicial o económico."
        ),
        dificultadDormir: textField("¿Tiene dificultad para dormir?"),
        padecePesadillas: textField("¿Padece de pesadillas?"),
        dificultadSocializar: textField("¿Se le dificulta socializar?"),
        redDeApoyo: textField("Personas que lo apoyan."),
        conflictoFamiliarOParejaActual: textField(
          "Conflicto familiar o de pareja actual."
        ),
        funcionDelConsumo: textField("Función del consumo en su vida."),
        consideraNecesitaAyuda: textField(
          "Si considera que necesita ayuda para dejar de beber o consumir."
        ),
        metaPrincipalActual: textField("Principal meta en este momento."),
      },
      required: [
        "haEstadoInternadoOtrasVeces",
        "numeroInternamientosPrevios",
        "seInternoVoluntariamente",
        "razonInternamiento",
        "haIdoAGrupos12Pasos",
        "tiempoAsistencia12Pasos",
        "cualesGrupos12Pasos",
        "lapsoMasLargoSinConsumir",
        "queLlevoARecaer",
        "edadInicioConsumo",
        "razonPrincipalInicio",
        "edadConsumoProblemaYContexto",
        "experienciasAdversasInfancia",
        "estadosAnimoFrecuentes",
        "problemasPorConsumo",
        "dificultadDormir",
        "padecePesadillas",
        "dificultadSocializar",
        "redDeApoyo",
        "conflictoFamiliarOParejaActual",
        "funcionDelConsumo",
        "consideraNecesitaAyuda",
        "metaPrincipalActual",
      ],
    },
  },
  required: [
    "encabezado",
    "fichaIdentificacion",
    "antecedentesPatologicos",
    "motivoConsulta",
    "entrevistaValoracion",
  ],
};

const informeValoracionSchema: Schema = {
  type: Type.OBJECT,
  description:
    "Tabla 2: Borrador clínico del Informe de Valoración. Interpreta, integra y sintetiza en lenguaje psicológico profesional (tercera persona) toda la información relevante expresada a lo largo de la entrevista. Deja en blanco \"\" únicamente si no existe base alguna en la entrevista.",
  properties: {
    historiaVida: textField(
      "Síntesis narrativa e interpretativa de la historia de vida del paciente (infancia, dinámica familiar, experiencias adversas, adolescencia, escolaridad/trabajo, relaciones afectivas, pérdidas y adultez) integrando todo lo relatado durante la entrevista."
    ),
    historiaConsumo: textField(
      "Síntesis clínica e interpretativa de la trayectoria de consumo: edad y contexto de inicio, sustancias consumidas, evolución y escalamiento, periodos de abstinencia, recaídas, detonantes, internamientos previos y situación reciente."
    ),
    patronesConsumo: {
      type: Type.OBJECT,
      properties: {
        inicio: textField(
          "Interpretación del patrón de consumo inicial (sustancia(s), edad, contexto social o emocional y frecuencia inicial si se infiere del relato)."
        ),
        actual: textField(
          "Interpretación del patrón de consumo actual o previo al ingreso (sustancias principales, frecuencia, cantidad, circunstancias o detonantes)."
        ),
        reaccion: textField(
          "Reacción física, emocional o conductual ante el consumo, sus efectos o la abstinencia (ej. alivio temporal, ansiedad, culpa, irritabilidad, insomnio, craving) inferida del relato."
        ),
      },
      required: ["inicio", "actual", "reaccion"],
    },
    actitudGeneralExamenMental: textField(
      "Interpretación preliminar de actitud general y examen mental observable únicamente desde el discurso verbalizado (disposición colaboradora/defensiva, coherencia y curso del lenguaje, afecto verbalizado, nivel de conciencia de enfermedad o insight). No inventes apariencia física ni contacto visual si no se mencionan."
    ),
    factoresRiesgo: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        "Lista de factores de riesgo clínicos, familiares, emocionales o contextuales identificados e interpretados a partir del relato del paciente; [] si no hay ninguno.",
    },
    factoresProtectores: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        "Lista de factores protectores (red de apoyo, motivación, metas, conciencia del problema, habilidades, experiencia previa de abstinencia) identificados a partir del relato; [] si no hay ninguno.",
    },
    impresionDiagnostica: textField(
      "Borrador preliminar de impresión diagnóstica clínica para revisión profesional, integrando el patrón de consumo y la sintomatología emocional/psicológica referida (aclarar que es preliminar y sujeta a validación clínica; no afirmar diagnósticos médicos sin sustento)."
    ),
    impresionMotivacional: textField(
      "Interpretación preliminar de la etapa motivacional de cambio (Prochaska y DiClemente: precontemplación, contemplación, preparación, acción o mantenimiento) justificada con lo que expresa el paciente sobre necesitar ayuda, metas y disposición al tratamiento."
    ),
  },
  required: [
    "historiaVida",
    "historiaConsumo",
    "patronesConsumo",
    "actitudGeneralExamenMental",
    "factoresRiesgo",
    "factoresProtectores",
    "impresionDiagnostica",
    "impresionMotivacional",
  ],
};

export const GEMINI_INFORME_ONLY_RESPONSE_SCHEMA: Schema =
  informeValoracionSchema;

export const GEMINI_VALORACION_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    speakerRoles: speakerRolesSchema,
    valoracionInicial: valoracionInicialSchema,
    informeValoracion: informeValoracionSchema,
    alertasClinicas: alertasClinicasSchema,
  },
  required: [
    "speakerRoles",
    "valoracionInicial",
    "informeValoracion",
    "alertasClinicas",
  ],
};

export const GEMINI_SESION_INDIVIDUAL_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    speakerRoles: speakerRolesSchema,
    sesionIndividual: {
      type: Type.OBJECT,
      description: "Entrada de Tabla 3: Registro de Sesiones Individuales.",
      properties: {
        numeroSesion: nullableString(
          "Número de sesión si se menciona explícitamente; si no, null."
        ),
        fecha: nullableString(
          "Fecha de la sesión si se menciona explícitamente; si no, null."
        ),
        temasTrabajados: textField("Temas trabajados durante la sesión."),
        observaciones: textField(
          "Observaciones clínicas objetivas de lo ocurrido en la sesión."
        ),
        recomendaciones: textField(
          "Recomendaciones terapéuticas acordadas o brindadas en esta sesión."
        ),
      },
      required: [
        "numeroSesion",
        "fecha",
        "temasTrabajados",
        "observaciones",
        "recomendaciones",
      ],
    },
    evolucionProceso: textField(
      "Borrador de evolución obtenida durante el proceso según lo verbalizado en la sesión."
    ),
    recomendacionesGenerales: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        "Lista de recomendaciones generales mencionadas en la sesión; [] si no se mencionan.",
    },
    alertasClinicas: alertasClinicasSchema,
  },
  required: [
    "speakerRoles",
    "sesionIndividual",
    "evolucionProceso",
    "recomendacionesGenerales",
    "alertasClinicas",
  ],
};
