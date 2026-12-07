"use client";

import type {
  EstadoCivil,
  EstadosAnimoFrecuentesSchema,
  ExperienciasAdversasInfanciaSchema,
  ItemConExplicacion,
  SustanciaClave,
  ValoracionInicial,
} from "@/lib/schemas/clinical-record";
import type { z } from "zod";
import { AutoResizeTextarea } from "./AutoResizeTextarea";

interface ValoracionInicialFormProps {
  value: ValoracionInicial;
  onChange: (updated: ValoracionInicial) => void;
}

type EaiKey = keyof z.infer<typeof ExperienciasAdversasInfanciaSchema>;
type MoodKey = keyof z.infer<typeof EstadosAnimoFrecuentesSchema>;

const SUSTANCIAS_LIST: ReadonlyArray<{ key: SustanciaClave; label: string }> = [
  { key: "alcohol", label: "Alcohol" },
  { key: "alucinogenos", label: "Alucinógenos" },
  { key: "anfetaminas", label: "Anfetaminas" },
  { key: "cocaina", label: "Cocaína" },
  { key: "codeina", label: "Codeína" },
  { key: "crack", label: "Crack" },
  { key: "inhalantes", label: "Inhalantes" },
  { key: "marihuana", label: "Marihuana" },
  { key: "tabaco", label: "Tabaco" },
  { key: "tranquilizantes", label: "Tranquilizantes" },
  { key: "otros", label: "Otros" },
];

const EAI_LIST: ReadonlyArray<{ key: EaiKey; label: string }> = [
  {
    key: "agresionViolenciaIntrafamiliar",
    label: "Agresión o violencia intrafamiliar",
  },
  { key: "carenciaAfectiva", label: "Carencia afectiva" },
  { key: "abusoSexualOViolacion", label: "Abuso sexual o violación" },
  { key: "carenciaEconomica", label: "Carencia económica" },
  { key: "ambienteConsumo", label: "Ambiente de consumo" },
  { key: "abandono", label: "Abandono" },
  { key: "problemasJudiciales", label: "Problemas judiciales" },
  { key: "fallecimientos", label: "Fallecimientos" },
  { key: "accidentes", label: "Accidentes" },
  { key: "bullying", label: "Bullying" },
];

const MOOD_LIST: ReadonlyArray<{ key: MoodKey; label: string }> = [
  { key: "ansiedadAtaquesPanico", label: "Ansiedad (Ataques de pánico)" },
  { key: "bienestar", label: "Bienestar" },
  { key: "culpa", label: "Culpa" },
  { key: "depresion", label: "Depresión" },
  { key: "enojo", label: "Enojo" },
  { key: "estadosCambiantes", label: "Estados cambiantes" },
  { key: "resentimiento", label: "Resentimiento" },
  { key: "verguenza", label: "Vergüenza" },
];

const selectClass =
  "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600";
const labelClass = "block text-xs font-semibold text-slate-700";

function TriStateControl({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean | null;
  onChange: (next: boolean | null) => void;
}) {
  return (
    <div className="min-w-0">
      <span className={labelClass}>{label}</span>
      <div className="mt-1.5 flex flex-wrap gap-2">
        {(
          [
            { label: "Sí", val: true },
            { label: "No", val: false },
            { label: "En blanco", val: null },
          ] as const
        ).map((opt) => (
          <button
            key={opt.label}
            type="button"
            onClick={() => onChange(opt.val)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
              value === opt.val
                ? "border-teal-600 bg-teal-50 text-teal-900"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function ValoracionInicialForm({
  value,
  onChange,
}: ValoracionInicialFormProps) {
  const nullableVal = (v: string | null) => v ?? "";
  const toNullable = (v: string) => (v.trim().length > 0 ? v : null);

  const updateEncabezado = (
    field: keyof ValoracionInicial["encabezado"],
    val: string
  ) =>
    onChange({
      ...value,
      encabezado: { ...value.encabezado, [field]: toNullable(val) },
    });

  const updateFicha = <K extends keyof ValoracionInicial["fichaIdentificacion"]>(
    field: K,
    val: ValoracionInicial["fichaIdentificacion"][K]
  ) =>
    onChange({
      ...value,
      fichaIdentificacion: { ...value.fichaIdentificacion, [field]: val },
    });

  const updateEntrevista = <
    K extends keyof ValoracionInicial["entrevistaValoracion"],
  >(
    field: K,
    val: ValoracionInicial["entrevistaValoracion"][K]
  ) =>
    onChange({
      ...value,
      entrevistaValoracion: { ...value.entrevistaValoracion, [field]: val },
    });

  const updateSustanciaCheck = (key: SustanciaClave, checked: boolean) => {
    const current = value.antecedentesPatologicos.personales.sustanciasConsumidas;
    onChange({
      ...value,
      antecedentesPatologicos: {
        ...value.antecedentesPatologicos,
        personales: {
          ...value.antecedentesPatologicos.personales,
          sustanciasConsumidas: {
            ...current,
            [key]: checked,
            sustanciaMayorConsumo:
              !checked && current.sustanciaMayorConsumo === key
                ? null
                : current.sustanciaMayorConsumo,
          },
        },
      },
    });
  };

  const updateEai = (key: EaiKey, next: ItemConExplicacion) => {
    updateEntrevista("experienciasAdversasInfancia", {
      ...value.entrevistaValoracion.experienciasAdversasInfancia,
      [key]: next,
    });
  };

  const updateMood = (key: MoodKey, next: ItemConExplicacion) => {
    updateEntrevista("estadosAnimoFrecuentes", {
      ...value.entrevistaValoracion.estadosAnimoFrecuentes,
      [key]: next,
    });
  };

  const sust = value.antecedentesPatologicos.personales.sustanciasConsumidas;

  return (
    <div className="space-y-6">
      {/* 1. Encabezado y Ficha de Identificación */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="border-b border-slate-100 pb-2 text-sm font-bold uppercase tracking-wide text-teal-800">
          Sección 1 — Encabezado y Ficha de Identificación
        </h3>

        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <div className="min-w-0">
            <label className={labelClass}>Fecha de ingreso</label>
            <AutoResizeTextarea
              compact
              placeholder="DD-MM-AAAA"
              value={nullableVal(value.encabezado.fechaIngreso)}
              onChange={(e) => updateEncabezado("fechaIngreso", e.target.value)}
              className="mt-1"
            />
          </div>
          <div className="min-w-0">
            <label className={labelClass}>Fecha de valoración</label>
            <AutoResizeTextarea
              compact
              placeholder="DD-MM-AAAA"
              value={nullableVal(value.encabezado.fechaValoracion)}
              onChange={(e) =>
                updateEncabezado("fechaValoracion", e.target.value)
              }
              className="mt-1"
            />
          </div>
          <div className="min-w-0">
            <label className={labelClass}>N° de Expediente</label>
            <AutoResizeTextarea
              compact
              placeholder="Ej. 18501"
              value={nullableVal(value.encabezado.numeroExpediente)}
              onChange={(e) =>
                updateEncabezado("numeroExpediente", e.target.value)
              }
              className="mt-1"
            />
          </div>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="min-w-0">
            <label className={labelClass}>Nombre completo</label>
            <AutoResizeTextarea
              compact
              value={nullableVal(value.fichaIdentificacion.nombre)}
              onChange={(e) => updateFicha("nombre", toNullable(e.target.value))}
              className="mt-1"
            />
          </div>
          <div className="min-w-0">
            <label className={labelClass}>Cédula</label>
            <AutoResizeTextarea
              compact
              value={nullableVal(value.fichaIdentificacion.cedula)}
              onChange={(e) => updateFicha("cedula", toNullable(e.target.value))}
              className="mt-1"
            />
          </div>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-4">
          <div className="min-w-0">
            <label className={labelClass}>Nacionalidad</label>
            <AutoResizeTextarea
              compact
              value={nullableVal(value.fichaIdentificacion.nacionalidad)}
              onChange={(e) =>
                updateFicha("nacionalidad", toNullable(e.target.value))
              }
              className="mt-1"
            />
          </div>
          <div className="min-w-0">
            <label className={labelClass}>Edad</label>
            <AutoResizeTextarea
              compact
              value={nullableVal(value.fichaIdentificacion.edad)}
              onChange={(e) => updateFicha("edad", toNullable(e.target.value))}
              className="mt-1"
            />
          </div>
          <div className="min-w-0">
            <label className={labelClass}>Sexo</label>
            <AutoResizeTextarea
              compact
              placeholder="F / M / Otro"
              value={nullableVal(value.fichaIdentificacion.sexo)}
              onChange={(e) => updateFicha("sexo", toNullable(e.target.value))}
              className="mt-1"
            />
          </div>
          <div className="min-w-0">
            <label className={labelClass}>Fecha de nacimiento</label>
            <AutoResizeTextarea
              compact
              placeholder="DD-MM-AAAA"
              value={nullableVal(value.fichaIdentificacion.fechaNacimiento)}
              onChange={(e) =>
                updateFicha("fechaNacimiento", toNullable(e.target.value))
              }
              className="mt-1"
            />
          </div>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="min-w-0">
            <label className={labelClass}>Estado civil</label>
            <select
              value={value.fichaIdentificacion.estadoCivil ?? ""}
              onChange={(e) => {
                const raw = e.target.value;
                updateFicha("estadoCivil", raw ? (raw as EstadoCivil) : null);
              }}
              className={selectClass}
            >
              <option value="">En blanco</option>
              <option value="soltero">Soltero(a)</option>
              <option value="casado">Casado(a)</option>
              <option value="divorciado">Divorciado(a)</option>
              <option value="otro">Otro</option>
            </select>
          </div>
          <div className="min-w-0">
            <label className={labelClass}>Otro estado civil (detalle)</label>
            <AutoResizeTextarea
              compact
              placeholder="Ej. Unión libre, viudo(a)"
              value={nullableVal(value.fichaIdentificacion.estadoCivilOtro)}
              onChange={(e) =>
                updateFicha("estadoCivilOtro", toNullable(e.target.value))
              }
              className="mt-1"
            />
          </div>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="min-w-0">
            <label className={labelClass}>Escolaridad</label>
            <AutoResizeTextarea
              compact
              value={nullableVal(value.fichaIdentificacion.escolaridad)}
              onChange={(e) =>
                updateFicha("escolaridad", toNullable(e.target.value))
              }
              className="mt-1"
            />
          </div>
          <div className="min-w-0">
            <label className={labelClass}>Ocupación</label>
            <AutoResizeTextarea
              compact
              value={nullableVal(value.fichaIdentificacion.ocupacion)}
              onChange={(e) =>
                updateFicha("ocupacion", toNullable(e.target.value))
              }
              className="mt-1"
            />
          </div>
          <div className="min-w-0">
            <label className={labelClass}>Domicilio</label>
            <AutoResizeTextarea
              compact
              value={nullableVal(value.fichaIdentificacion.domicilio)}
              onChange={(e) =>
                updateFicha("domicilio", toNullable(e.target.value))
              }
              className="mt-1"
            />
          </div>
          <div className="min-w-0">
            <label className={labelClass}>Teléfono</label>
            <AutoResizeTextarea
              compact
              value={nullableVal(value.fichaIdentificacion.telefono)}
              onChange={(e) =>
                updateFicha("telefono", toNullable(e.target.value))
              }
              className="mt-1"
            />
          </div>
          <div className="min-w-0">
            <label className={labelClass}>Contacto de emergencia</label>
            <AutoResizeTextarea
              compact
              value={nullableVal(
                value.fichaIdentificacion.contactoEmergenciaNombre
              )}
              onChange={(e) =>
                updateFicha(
                  "contactoEmergenciaNombre",
                  toNullable(e.target.value)
                )
              }
              className="mt-1"
            />
          </div>
          <div className="min-w-0">
            <label className={labelClass}>Teléfono contacto de emergencia</label>
            <AutoResizeTextarea
              compact
              value={nullableVal(
                value.fichaIdentificacion.contactoEmergenciaTelefono
              )}
              onChange={(e) =>
                updateFicha(
                  "contactoEmergenciaTelefono",
                  toNullable(e.target.value)
                )
              }
              className="mt-1"
            />
          </div>
        </div>
      </section>

      {/* 2. Antecedentes Patológicos y Sustancias */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="border-b border-slate-100 pb-2 text-sm font-bold uppercase tracking-wide text-teal-800">
          Antecedentes Patológicos (Personales y Familiares)
        </h3>

        <div className="mt-4 space-y-4">
          <p className="text-xs font-bold uppercase text-slate-500">
            Personales
          </p>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="min-w-0">
              <label className={labelClass}>Médicos</label>
              <AutoResizeTextarea
                value={value.antecedentesPatologicos.personales.medicos}
                onChange={(e) =>
                  onChange({
                    ...value,
                    antecedentesPatologicos: {
                      ...value.antecedentesPatologicos,
                      personales: {
                        ...value.antecedentesPatologicos.personales,
                        medicos: e.target.value,
                      },
                    },
                  })
                }
                className="mt-1"
              />
            </div>
            <div className="min-w-0">
              <label className={labelClass}>Psiquiátricos</label>
              <AutoResizeTextarea
                value={value.antecedentesPatologicos.personales.psiquiatricos}
                onChange={(e) =>
                  onChange({
                    ...value,
                    antecedentesPatologicos: {
                      ...value.antecedentesPatologicos,
                      personales: {
                        ...value.antecedentesPatologicos.personales,
                        psiquiatricos: e.target.value,
                      },
                    },
                  })
                }
                className="mt-1"
              />
            </div>
            <div className="min-w-0">
              <label className={labelClass}>Sociales</label>
              <AutoResizeTextarea
                value={value.antecedentesPatologicos.personales.sociales}
                onChange={(e) =>
                  onChange({
                    ...value,
                    antecedentesPatologicos: {
                      ...value.antecedentesPatologicos,
                      personales: {
                        ...value.antecedentesPatologicos.personales,
                        sociales: e.target.value,
                      },
                    },
                  })
                }
                className="mt-1"
              />
            </div>
          </div>

          {/* Sustancias */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs font-semibold text-slate-800">
                Sustancias consumidas en algún momento (la de mayor consumo se
                resalta en el .docx)
              </p>
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-slate-600">
                  Mayor consumo:
                </span>
                <select
                  value={sust.sustanciaMayorConsumo ?? ""}
                  onChange={(e) => {
                    const selected = e.target.value
                      ? (e.target.value as SustanciaClave)
                      : null;
                    onChange({
                      ...value,
                      antecedentesPatologicos: {
                        ...value.antecedentesPatologicos,
                        personales: {
                          ...value.antecedentesPatologicos.personales,
                          sustanciasConsumidas: {
                            ...sust,
                            ...(selected ? { [selected]: true } : {}),
                            sustanciaMayorConsumo: selected,
                          },
                        },
                      },
                    });
                  }}
                  className="rounded-lg border border-orange-300 bg-orange-50 px-2.5 py-1 text-xs font-semibold text-orange-950 focus:outline-none"
                >
                  <option value="">En blanco / Ninguna</option>
                  {SUSTANCIAS_LIST.map((s) => (
                    <option key={s.key} value={s.key}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
              {SUSTANCIAS_LIST.map((s) => {
                const isPrimary = sust.sustanciaMayorConsumo === s.key;
                return (
                  <label
                    key={s.key}
                    className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition ${
                      isPrimary
                        ? "border-orange-400 bg-[#F4B083]/45 text-slate-900"
                        : sust[s.key]
                          ? "border-teal-300 bg-teal-50 text-teal-900"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={sust[s.key]}
                      onChange={(e) =>
                        updateSustanciaCheck(s.key, e.target.checked)
                      }
                      className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                    />
                    <span>{s.label}</span>
                  </label>
                );
              })}
            </div>

            {sust.otros && (
              <div className="mt-3 min-w-0">
                <label className={labelClass}>
                  Especifique otras sustancias
                </label>
                <AutoResizeTextarea
                  compact
                  value={sust.otrosDetalle}
                  onChange={(e) =>
                    onChange({
                      ...value,
                      antecedentesPatologicos: {
                        ...value.antecedentesPatologicos,
                        personales: {
                          ...value.antecedentesPatologicos.personales,
                          sustanciasConsumidas: {
                            ...sust,
                            otrosDetalle: e.target.value,
                          },
                        },
                      },
                    })
                  }
                  className="mt-1"
                />
              </div>
            )}
          </div>

          <p className="pt-2 text-xs font-bold uppercase text-slate-500">
            Familiares
          </p>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="min-w-0">
              <label className={labelClass}>Médicos</label>
              <AutoResizeTextarea
                value={value.antecedentesPatologicos.familiares.medicos}
                onChange={(e) =>
                  onChange({
                    ...value,
                    antecedentesPatologicos: {
                      ...value.antecedentesPatologicos,
                      familiares: {
                        ...value.antecedentesPatologicos.familiares,
                        medicos: e.target.value,
                      },
                    },
                  })
                }
                className="mt-1"
              />
            </div>
            <div className="min-w-0">
              <label className={labelClass}>Psiquiátricos</label>
              <AutoResizeTextarea
                value={value.antecedentesPatologicos.familiares.psiquiatricos}
                onChange={(e) =>
                  onChange({
                    ...value,
                    antecedentesPatologicos: {
                      ...value.antecedentesPatologicos,
                      familiares: {
                        ...value.antecedentesPatologicos.familiares,
                        psiquiatricos: e.target.value,
                      },
                    },
                  })
                }
                className="mt-1"
              />
            </div>
            <div className="min-w-0">
              <label className={labelClass}>Sociales</label>
              <AutoResizeTextarea
                value={value.antecedentesPatologicos.familiares.sociales}
                onChange={(e) =>
                  onChange({
                    ...value,
                    antecedentesPatologicos: {
                      ...value.antecedentesPatologicos,
                      familiares: {
                        ...value.antecedentesPatologicos.familiares,
                        sociales: e.target.value,
                      },
                    },
                  })
                }
                className="mt-1"
              />
            </div>
          </div>

          <div className="min-w-0">
            <label className={labelClass}>Motivo de consulta</label>
            <AutoResizeTextarea
              value={value.motivoConsulta}
              onChange={(e) =>
                onChange({ ...value, motivoConsulta: e.target.value })
              }
              className="mt-1"
            />
          </div>
        </div>
      </section>

      {/* 3. Entrevista de Valoración: Historial de Consumo */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="border-b border-slate-100 pb-2 text-sm font-bold uppercase tracking-wide text-teal-800">
          Entrevista de Valoración: Historial de Vida y Consumo
        </h3>

        <div className="mt-4 space-y-4">
          <div className="grid gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
            <TriStateControl
              label="¿Ha estado internado otras veces?"
              value={value.entrevistaValoracion.haEstadoInternadoOtrasVeces}
              onChange={(v) =>
                updateEntrevista("haEstadoInternadoOtrasVeces", v)
              }
            />
            <div className="min-w-0">
              <label className={labelClass}>N° de veces</label>
              <AutoResizeTextarea
                compact
                value={nullableVal(
                  value.entrevistaValoracion.numeroInternamientosPrevios
                )}
                onChange={(e) =>
                  updateEntrevista(
                    "numeroInternamientosPrevios",
                    toNullable(e.target.value)
                  )
                }
                className="mt-1"
              />
            </div>

            <TriStateControl
              label="¿Se internó voluntariamente?"
              value={value.entrevistaValoracion.seInternoVoluntariamente}
              onChange={(v) => updateEntrevista("seInternoVoluntariamente", v)}
            />
            <div className="min-w-0">
              <label className={labelClass}>¿Por qué?</label>
              <AutoResizeTextarea
                compact
                value={value.entrevistaValoracion.razonInternamiento}
                onChange={(e) =>
                  updateEntrevista("razonInternamiento", e.target.value)
                }
                className="mt-1"
              />
            </div>

            <TriStateControl
              label="¿Ha ido a grupos de 12 pasos?"
              value={value.entrevistaValoracion.haIdoAGrupos12Pasos}
              onChange={(v) => updateEntrevista("haIdoAGrupos12Pasos", v)}
            />
            <div className="min-w-0">
              <label className={labelClass}>Tiempo de asistencia</label>
              <AutoResizeTextarea
                compact
                value={nullableVal(
                  value.entrevistaValoracion.tiempoAsistencia12Pasos
                )}
                onChange={(e) =>
                  updateEntrevista(
                    "tiempoAsistencia12Pasos",
                    toNullable(e.target.value)
                  )
                }
                className="mt-1"
              />
            </div>
          </div>

          <div className="min-w-0">
            <label className={labelClass}>¿A cuáles grupos de 12 pasos?</label>
            <AutoResizeTextarea
              compact
              value={value.entrevistaValoracion.cualesGrupos12Pasos}
              onChange={(e) =>
                updateEntrevista("cualesGrupos12Pasos", e.target.value)
              }
              className="mt-1"
            />
          </div>

          <div className="min-w-0">
            <label className={labelClass}>
              ¿Cuánto ha sido el lapso de tiempo más largo que se ha mantenido
              sin consumir?
            </label>
            <AutoResizeTextarea
              value={value.entrevistaValoracion.lapsoMasLargoSinConsumir}
              onChange={(e) =>
                updateEntrevista("lapsoMasLargoSinConsumir", e.target.value)
              }
              className="mt-1"
            />
          </div>

          <div className="min-w-0">
            <label className={labelClass}>¿Qué lo llevó a recaer?</label>
            <AutoResizeTextarea
              value={value.entrevistaValoracion.queLlevoARecaer}
              onChange={(e) =>
                updateEntrevista("queLlevoARecaer", e.target.value)
              }
              className="mt-1"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="min-w-0">
              <label className={labelClass}>
                ¿A qué edad inició la ingestión de alcohol u otro tipo de
                drogas?
              </label>
              <AutoResizeTextarea
                value={value.entrevistaValoracion.edadInicioConsumo}
                onChange={(e) =>
                  updateEntrevista("edadInicioConsumo", e.target.value)
                }
                className="mt-1"
              />
            </div>
            <div className="min-w-0">
              <label className={labelClass}>
                ¿Cuál fue la razón principal de su inicio en el consumo?
              </label>
              <AutoResizeTextarea
                value={value.entrevistaValoracion.razonPrincipalInicio}
                onChange={(e) =>
                  updateEntrevista("razonPrincipalInicio", e.target.value)
                }
                className="mt-1"
              />
            </div>
          </div>

          <div className="min-w-0">
            <label className={labelClass}>
              ¿A qué edad el consumo se convirtió en un problema? ¿Qué estaba
              sucediendo en ese momento?
            </label>
            <AutoResizeTextarea
              value={value.entrevistaValoracion.edadConsumoProblemaYContexto}
              onChange={(e) =>
                updateEntrevista("edadConsumoProblemaYContexto", e.target.value)
              }
              className="mt-1"
            />
          </div>
        </div>
      </section>

      {/* 4. Las 10 Experiencias Adversas en la Infancia */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="border-b border-slate-100 pb-2 text-sm font-bold uppercase tracking-wide text-teal-800">
          Experiencias Adversas en la Infancia (10 ítems)
        </h3>
        <div className="mt-3 divide-y divide-slate-100">
          {EAI_LIST.map(({ key, label }) => {
            const item =
              value.entrevistaValoracion.experienciasAdversasInfancia[key];
            return (
              <div
                key={key}
                className="grid items-start gap-3 py-2.5 sm:grid-cols-12"
              >
                <label className="flex cursor-pointer items-center gap-2.5 pt-1.5 text-xs font-medium text-slate-800 sm:col-span-5">
                  <input
                    type="checkbox"
                    checked={item.presente}
                    onChange={(e) =>
                      updateEai(key, { ...item, presente: e.target.checked })
                    }
                    className="h-4 w-4 shrink-0 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                  />
                  <span>{label}</span>
                </label>
                <div className="min-w-0 sm:col-span-7">
                  <AutoResizeTextarea
                    compact
                    autoMinHeight={36}
                    placeholder="Explique..."
                    value={item.explique}
                    onChange={(e) =>
                      updateEai(key, { ...item, explique: e.target.value })
                    }
                    className="border-slate-200 bg-slate-50 text-xs focus:bg-white"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 5. Los 8 Estados de Ánimo Más Frecuentes */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="border-b border-slate-100 pb-2 text-sm font-bold uppercase tracking-wide text-teal-800">
          Estados de Ánimo Más Frecuentes (8 ítems)
        </h3>
        <div className="mt-3 divide-y divide-slate-100">
          {MOOD_LIST.map(({ key, label }) => {
            const item = value.entrevistaValoracion.estadosAnimoFrecuentes[key];
            return (
              <div
                key={key}
                className="grid items-start gap-3 py-2.5 sm:grid-cols-12"
              >
                <label className="flex cursor-pointer items-center gap-2.5 pt-1.5 text-xs font-medium text-slate-800 sm:col-span-5">
                  <input
                    type="checkbox"
                    checked={item.presente}
                    onChange={(e) =>
                      updateMood(key, { ...item, presente: e.target.checked })
                    }
                    className="h-4 w-4 shrink-0 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                  />
                  <span>{label}</span>
                </label>
                <div className="min-w-0 sm:col-span-7">
                  <AutoResizeTextarea
                    compact
                    autoMinHeight={36}
                    placeholder="Explique..."
                    value={item.explique}
                    onChange={(e) =>
                      updateMood(key, { ...item, explique: e.target.value })
                    }
                    className="border-slate-200 bg-slate-50 text-xs focus:bg-white"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 6. Impacto, Sueño, Red de Apoyo y Metas */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="border-b border-slate-100 pb-2 text-sm font-bold uppercase tracking-wide text-teal-800">
          Impacto del Consumo, Sueño, Red de Apoyo y Metas
        </h3>
        <div className="mt-4 space-y-4">
          <div className="min-w-0">
            <label className={labelClass}>
              ¿Cuáles problemas ha tenido por su forma de consumir (familiar,
              pareja, laboral, social, judicial o económico)?
            </label>
            <AutoResizeTextarea
              value={value.entrevistaValoracion.problemasPorConsumo}
              onChange={(e) =>
                updateEntrevista("problemasPorConsumo", e.target.value)
              }
              className="mt-1"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="min-w-0">
              <label className={labelClass}>
                ¿Tiene dificultad para dormir?
              </label>
              <AutoResizeTextarea
                compact
                value={value.entrevistaValoracion.dificultadDormir}
                onChange={(e) =>
                  updateEntrevista("dificultadDormir", e.target.value)
                }
                className="mt-1"
              />
            </div>
            <div className="min-w-0">
              <label className={labelClass}>¿Padece de pesadillas?</label>
              <AutoResizeTextarea
                compact
                value={value.entrevistaValoracion.padecePesadillas}
                onChange={(e) =>
                  updateEntrevista("padecePesadillas", e.target.value)
                }
                className="mt-1"
              />
            </div>
            <div className="min-w-0">
              <label className={labelClass}>
                ¿Se le dificulta socializar?
              </label>
              <AutoResizeTextarea
                compact
                value={value.entrevistaValoracion.dificultadSocializar}
                onChange={(e) =>
                  updateEntrevista("dificultadSocializar", e.target.value)
                }
                className="mt-1"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="min-w-0">
              <label className={labelClass}>
                ¿Quiénes son las personas que lo apoyan? (Red de apoyo)
              </label>
              <AutoResizeTextarea
                value={value.entrevistaValoracion.redDeApoyo}
                onChange={(e) => updateEntrevista("redDeApoyo", e.target.value)}
                className="mt-1"
              />
            </div>
            <div className="min-w-0">
              <label className={labelClass}>
                Actualmente, ¿tiene algún conflicto familiar o de pareja?
              </label>
              <AutoResizeTextarea
                value={
                  value.entrevistaValoracion.conflictoFamiliarOParejaActual
                }
                onChange={(e) =>
                  updateEntrevista(
                    "conflictoFamiliarOParejaActual",
                    e.target.value
                  )
                }
                className="mt-1"
              />
            </div>
          </div>

          <div className="min-w-0">
            <label className={labelClass}>
              ¿Cuál es la función del consumo en su vida?
            </label>
            <AutoResizeTextarea
              value={value.entrevistaValoracion.funcionDelConsumo}
              onChange={(e) =>
                updateEntrevista("funcionDelConsumo", e.target.value)
              }
              className="mt-1"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="min-w-0">
              <label className={labelClass}>
                ¿Considera que necesita ayuda para dejar de beber o consumir?
              </label>
              <AutoResizeTextarea
                value={value.entrevistaValoracion.consideraNecesitaAyuda}
                onChange={(e) =>
                  updateEntrevista("consideraNecesitaAyuda", e.target.value)
                }
                className="mt-1"
              />
            </div>
            <div className="min-w-0">
              <label className={labelClass}>
                ¿Cuál es su principal meta en este momento?
              </label>
              <AutoResizeTextarea
                value={value.entrevistaValoracion.metaPrincipalActual}
                onChange={(e) =>
                  updateEntrevista("metaPrincipalActual", e.target.value)
                }
                className="mt-1"
              />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
