import { NextResponse } from "next/server";
import { ConfirmSessionRequestSchema } from "@/lib/schemas/clinical-record";
import { clinicalSessionRepository } from "@/lib/server/session-repository";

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

    const parsed = ConfirmSessionRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            "Datos inválidos o falta confirmación de revisión humana obligatoria (humanReviewed: true).",
          details: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const confirmedRecord = await clinicalSessionRepository.saveConfirmed(
      parsed.data
    );

    return NextResponse.json(confirmedRecord, {
      status: 201,
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json(
      {
        error:
          "Ocurrió un error interno al registrar la nota clínica confirmada.",
      },
      { status: 500 }
    );
  }
}

export async function GET(): Promise<NextResponse> {
  try {
    const records = await clinicalSessionRepository.listConfirmed();
    return NextResponse.json(
      { count: records.length, records },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { error: "No se pudieron consultar los registros confirmados." },
      { status: 500 }
    );
  }
}
