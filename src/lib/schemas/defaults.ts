import {
  NO_REFIERE,
  type AlertasClinicas,
  type InformeValoracion,
  type ItemConExplicacion,
  type RegistroSesionesIndividuales,
  type SesionIndividualEntry,
  type ValoracionInicial,
} from "./clinical-record";

const emptyItem = (): ItemConExplicacion => ({
  presente: false,
  explique: NO_REFIERE,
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
        medicos: NO_REFIERE,
        psiquiatricos: NO_REFIERE,
        sociales: NO_REFIERE,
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
          otrosDetalle: NO_REFIERE,
          sustanciaMayorConsumo: null,
        },
      },
      familiares: {
        medicos: NO_REFIERE,
        psiquiatricos: NO_REFIERE,
        sociales: NO_REFIERE,
      },
    },
    motivoConsulta: NO_REFIERE,
    entrevistaValoracion: {
      haEstadoInternadoOtrasVeces: null,
      numeroInternamientosPrevios: null,
      seInternoVoluntariamente: null,
      razonInternamiento: NO_REFIERE,
      haIdoAGrupos12Pasos: null,
      tiempoAsistencia12Pasos: null,
      cualesGrupos12Pasos: NO_REFIERE,
      lapsoMasLargoSinConsumir: NO_REFIERE,
      queLlevoARecaer: NO_REFIERE,
      edadInicioConsumo: NO_REFIERE,
      razonPrincipalInicio: NO_REFIERE,
      edadConsumoProblemaYContexto: NO_REFIERE,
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
      problemasPorConsumo: NO_REFIERE,
      dificultadDormir: NO_REFIERE,
      padecePesadillas: NO_REFIERE,
      dificultadSocializar: NO_REFIERE,
      redDeApoyo: NO_REFIERE,
      conflictoFamiliarOParejaActual: NO_REFIERE,
      funcionDelConsumo: NO_REFIERE,
      consideraNecesitaAyuda: NO_REFIERE,
      metaPrincipalActual: NO_REFIERE,
    },
  };
}

export function createEmptyInformeValoracion(): InformeValoracion {
  return {
    historiaVida: NO_REFIERE,
    historiaConsumo: NO_REFIERE,
    patronesConsumo: {
      inicio: NO_REFIERE,
      actual: NO_REFIERE,
      reaccion: NO_REFIERE,
    },
    actitudGeneralExamenMental: NO_REFIERE,
    factoresRiesgo: [],
    factoresProtectores: [],
    impresionDiagnostica: NO_REFIERE,
    impresionMotivacional: NO_REFIERE,
  };
}

export function createEmptySesionIndividualEntry(): SesionIndividualEntry {
  return {
    numeroSesion: null,
    fecha: null,
    temasTrabajados: NO_REFIERE,
    observaciones: NO_REFIERE,
    recomendaciones: NO_REFIERE,
  };
}

export function createEmptyRegistroSesiones(): RegistroSesionesIndividuales {
  return {
    sesiones: [createEmptySesionIndividualEntry()],
    evolucionProceso: NO_REFIERE,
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
