import {
  type AlertasClinicas,
  type InformeValoracion,
  type ItemConExplicacion,
  type RegistroSesionesIndividuales,
  type SesionIndividualEntry,
  type ValoracionInicial,
} from "./clinical-record";

const emptyItem = (): ItemConExplicacion => ({
  presente: false,
  explique: "",
});

export function createEmptyValoracionInicial(): ValoracionInicial {
  return {
    encabezado: {
      fechaIngreso: null,
      fechaValoracion: null,
      numeroExpediente: null,
    },
    fichaIdentificacion: {
      nombre: null,
      cedula: null,
      nacionalidad: null,
      edad: null,
      sexo: null,
      fechaNacimiento: null,
      estadoCivil: null,
      estadoCivilOtro: null,
      escolaridad: null,
      ocupacion: null,
      domicilio: null,
      telefono: null,
      contactoEmergenciaNombre: null,
      contactoEmergenciaTelefono: null,
    },
    antecedentesPatologicos: {
      personales: {
        medicos: "",
        psiquiatricos: "",
        sociales: "",
        sustanciasConsumidas: {
          alcohol: false,
          alucinogenos: false,
          anfetaminas: false,
          cocaina: false,
          codeina: false,
          crack: false,
          inhalantes: false,
          marihuana: false,
          tabaco: false,
          tranquilizantes: false,
          otros: false,
          otrosDetalle: "",
          sustanciaMayorConsumo: null,
        },
      },
      familiares: {
        medicos: "",
        psiquiatricos: "",
        sociales: "",
      },
    },
    motivoConsulta: "",
    entrevistaValoracion: {
      haEstadoInternadoOtrasVeces: null,
      numeroInternamientosPrevios: null,
      seInternoVoluntariamente: null,
      razonInternamiento: "",
      haIdoAGrupos12Pasos: null,
      tiempoAsistencia12Pasos: null,
      cualesGrupos12Pasos: "",
      lapsoMasLargoSinConsumir: "",
      queLlevoARecaer: "",
      edadInicioConsumo: "",
      razonPrincipalInicio: "",
      edadConsumoProblemaYContexto: "",
      experienciasAdversasInfancia: {
        agresionViolenciaIntrafamiliar: emptyItem(),
        carenciaAfectiva: emptyItem(),
        abusoSexualOViolacion: emptyItem(),
        carenciaEconomica: emptyItem(),
        ambienteConsumo: emptyItem(),
        abandono: emptyItem(),
        problemasJudiciales: emptyItem(),
        fallecimientos: emptyItem(),
        accidentes: emptyItem(),
        bullying: emptyItem(),
      },
      estadosAnimoFrecuentes: {
        ansiedadAtaquesPanico: emptyItem(),
        bienestar: emptyItem(),
        culpa: emptyItem(),
        depresion: emptyItem(),
        enojo: emptyItem(),
        estadosCambiantes: emptyItem(),
        resentimiento: emptyItem(),
        verguenza: emptyItem(),
      },
      problemasPorConsumo: "",
      dificultadDormir: "",
      padecePesadillas: "",
      dificultadSocializar: "",
      redDeApoyo: "",
      conflictoFamiliarOParejaActual: "",
      funcionDelConsumo: "",
      consideraNecesitaAyuda: "",
      metaPrincipalActual: "",
    },
  };
}

export function createEmptyInformeValoracion(): InformeValoracion {
  return {
    historiaVida: "",
    historiaConsumo: "",
    patronesConsumo: {
      inicio: "",
      actual: "",
      reaccion: "",
    },
    actitudGeneralExamenMental: "",
    factoresRiesgo: [],
    factoresProtectores: [],
    impresionDiagnostica: "",
    impresionMotivacional: "",
  };
}

export function createEmptySesionIndividualEntry(): SesionIndividualEntry {
  return {
    numeroSesion: null,
    fecha: null,
    temasTrabajados: "",
    observaciones: "",
    recomendaciones: "",
  };
}

export function createEmptyRegistroSesiones(): RegistroSesionesIndividuales {
  return {
    sesiones: [createEmptySesionIndividualEntry()],
    evolucionProceso: "",
    recomendacionesGenerales: [],
  };
}

export function createEmptyAlertasClinicas(): AlertasClinicas {
  return {
    ideacionSuicida: null,
    riesgoAutolesion: null,
    violenciaORiesgoTerceros: null,
    sintomasAbstinenciaAguda: null,
    otrasAlertas: null,
  };
}
