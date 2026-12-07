import { NextResponse } from "next/server";
import { SynthesizeInformeRequestSchema } from "@/lib/schemas/clinical-record";
import { ServerConfigError } from "@/lib/server/env";
import {
  ClinicalExtractionError,
  synthesizeInformeValoracion,
} from "@/lib/server/gemini";

export async function POST(request: Request): Promise<NextResponse> {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "El cuerpo de la solicitud debe ser JSON válido." },
        { status: 400 }
      );
    }

    const parsed = SynthesizeInformeRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            "Datos inválidos para interpretar el Informe de Valoración con IA.",
          details: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const informeValoracion = await synthesizeInformeValoracion({
      valoracionInicial: parsed.data.valoracionInicial,
      utterances: parsed.data.utterances,
    });

    return NextResponse.json(
      { informeValoracion },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    if (error instanceof ServerConfigError) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (error instanceof ClinicalExtractionError) {
      return NextResponse.json({ error: error.message }, { status: 502 });
    }
    return NextResponse.json(
      {
        error:
          "Ocurrió un error interno inesperado al interpretar el Informe de Valoración.",
      },
      { status: 500 }
    );
  }
}
