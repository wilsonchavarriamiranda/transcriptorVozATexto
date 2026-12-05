import "server-only";
import { randomUUID } from "node:crypto";
import {
  ConfirmedClinicalRecordSchema,
  type ConfirmedClinicalRecord,
  type ConfirmSessionRequest,
} from "@/lib/schemas/clinical-record";

/**
 * Interfaz de repositorio lista para intercambiar por Prisma / Drizzle / PostgreSQL en Fase 2.
 */
export interface ClinicalSessionRepository {
  saveConfirmed(input: ConfirmSessionRequest): Promise<ConfirmedClinicalRecord>;
  findById(recordId: string): Promise<ConfirmedClinicalRecord | null>;
  listConfirmed(): Promise<ConfirmedClinicalRecord[]>;
  deleteById(recordId: string): Promise<boolean>;
}

class InMemoryClinicalSessionRepository implements ClinicalSessionRepository {
  private readonly store: Map<string, ConfirmedClinicalRecord>;

  constructor(backingMap?: Map<string, ConfirmedClinicalRecord>) {
    this.store = backingMap ?? new Map<string, ConfirmedClinicalRecord>();
  }

  async saveConfirmed(
    input: ConfirmSessionRequest
  ): Promise<ConfirmedClinicalRecord> {
    const record: ConfirmedClinicalRecord = ConfirmedClinicalRecordSchema.parse(
      {
        recordId: `rec_${randomUUID()}`,
        draftId: input.draftId ?? null,
        sessionType: input.sessionType,
        status: "confirmed",
        humanReviewed: true,
        reviewerName: input.reviewerName?.trim() || null,
        reviewerNotes: input.reviewerNotes?.trim() || null,
        confirmedAt: new Date().toISOString(),
        transcript: input.transcript ?? null,
        data: input.data,
      }
    );

    this.store.set(record.recordId, record);
    return record;
  }

  async findById(recordId: string): Promise<ConfirmedClinicalRecord | null> {
    return this.store.get(recordId) ?? null;
  }

  async listConfirmed(): Promise<ConfirmedClinicalRecord[]> {
    return Array.from(this.store.values()).sort((a, b) =>
      b.confirmedAt.localeCompare(a.confirmedAt)
    );
  }

  async deleteById(recordId: string): Promise<boolean> {
    return this.store.delete(recordId);
  }
}

// Preserva el mapa en memoria entre recargas en caliente durante desarrollo
const globalForClinicalRepo = globalThis as unknown as {
  __clinicalSessionStore?: Map<string, ConfirmedClinicalRecord>;
};

const backingStore =
  globalForClinicalRepo.__clinicalSessionStore ??
  new Map<string, ConfirmedClinicalRecord>();

if (process.env.NODE_ENV !== "production") {
  globalForClinicalRepo.__clinicalSessionStore = backingStore;
}

export const clinicalSessionRepository: ClinicalSessionRepository =
  new InMemoryClinicalSessionRepository(backingStore);
