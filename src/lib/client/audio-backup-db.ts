"use client";

import type { SessionType } from "@/lib/schemas/clinical-record";

const DB_NAME = "clinical_audio_backup_db";
const DB_VERSION = 1;
const STORE_RECORDINGS = "recordings";
const STORE_CHUNKS = "chunks";

export type BackupRecordingStatus = "recording" | "ready" | "processed";

export interface StoredRecordingMeta {
  id: string;
  sessionType: SessionType;
  createdAt: string;
  updatedAt: string;
  durationSeconds: number;
  mimeType: string;
  status: BackupRecordingStatus;
  chunkCount: number;
  totalBytes: number;
}

interface StoredChunk {
  id: string;
  recordingId: string;
  index: number;
  blob: Blob;
  createdAt: number;
}

function isIndexedDbAvailable(): boolean {
  return typeof window !== "undefined" && "indexedDB" in window;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isIndexedDbAvailable()) {
      reject(new Error("IndexedDB no está disponible en este navegador."));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_RECORDINGS)) {
        const recStore = db.createObjectStore(STORE_RECORDINGS, {
          keyPath: "id",
        });
        recStore.createIndex("createdAt", "createdAt", { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_CHUNKS)) {
        const chunkStore = db.createObjectStore(STORE_CHUNKS, {
          keyPath: "id",
        });
        chunkStore.createIndex("recordingId", "recordingId", { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Error abriendo IndexedDB."));
  });
}

function runTx<T>(
  db: IDBDatabase,
  storeNames: string[],
  mode: IDBTransactionMode,
  executor: (tx: IDBTransaction) => Promise<T> | T
): Promise<T> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeNames, mode);
    let resultValue: T;

    tx.oncomplete = () => resolve(resultValue);
    tx.onerror = () =>
      reject(tx.error ?? new Error("Error en transacción de IndexedDB."));
    tx.onabort = () =>
      reject(tx.error ?? new Error("Transacción de IndexedDB abortada."));

    Promise.resolve(executor(tx))
      .then((val) => {
        resultValue = val;
      })
      .catch((err) => {
        try {
          tx.abort();
        } catch {
          // ignore abort errors
        }
        reject(err);
      });
  });
}

function reqToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Error en solicitud de IndexedDB."));
  });
}

export async function createRecordingBackup(params: {
  id: string;
  sessionType: SessionType;
  mimeType: string;
}): Promise<StoredRecordingMeta> {
  const db = await openDatabase();
  const now = new Date().toISOString();
  const meta: StoredRecordingMeta = {
    id: params.id,
    sessionType: params.sessionType,
    createdAt: now,
    updatedAt: now,
    durationSeconds: 0,
    mimeType: params.mimeType || "audio/webm",
    status: "recording",
    chunkCount: 0,
    totalBytes: 0,
  };

  try {
    await runTx(db, [STORE_RECORDINGS], "readwrite", async (tx) => {
      await reqToPromise(tx.objectStore(STORE_RECORDINGS).put(meta));
    });
    return meta;
  } finally {
    db.close();
  }
}

export async function appendRecordingChunk(params: {
  recordingId: string;
  index: number;
  blob: Blob;
  durationSeconds: number;
}): Promise<void> {
  if (params.blob.size === 0) return;
  const db = await openDatabase();

  try {
    await runTx(
      db,
      [STORE_RECORDINGS, STORE_CHUNKS],
      "readwrite",
      async (tx) => {
        const recStore = tx.objectStore(STORE_RECORDINGS);
        const chunkStore = tx.objectStore(STORE_CHUNKS);

        const chunk: StoredChunk = {
          id: `${params.recordingId}_${String(params.index).padStart(6, "0")}`,
          recordingId: params.recordingId,
          index: params.index,
          blob: params.blob,
          createdAt: Date.now(),
        };
        await reqToPromise(chunkStore.put(chunk));

        const existing = (await reqToPromise(
          recStore.get(params.recordingId)
        )) as StoredRecordingMeta | undefined;
        if (existing) {
          const updated: StoredRecordingMeta = {
            ...existing,
            updatedAt: new Date().toISOString(),
            durationSeconds: params.durationSeconds,
            chunkCount: existing.chunkCount + 1,
            totalBytes: existing.totalBytes + params.blob.size,
          };
          await reqToPromise(recStore.put(updated));
        }
      }
    );
  } finally {
    db.close();
  }
}

export async function updateRecordingBackupStatus(params: {
  recordingId: string;
  status: BackupRecordingStatus;
  durationSeconds?: number;
}): Promise<void> {
  const db = await openDatabase();
  try {
    await runTx(db, [STORE_RECORDINGS], "readwrite", async (tx) => {
      const store = tx.objectStore(STORE_RECORDINGS);
      const existing = (await reqToPromise(
        store.get(params.recordingId)
      )) as StoredRecordingMeta | undefined;
      if (!existing) return;
      const updated: StoredRecordingMeta = {
        ...existing,
        status: params.status,
        durationSeconds:
          typeof params.durationSeconds === "number"
            ? params.durationSeconds
            : existing.durationSeconds,
        updatedAt: new Date().toISOString(),
      };
      await reqToPromise(store.put(updated));
    });
  } finally {
    db.close();
  }
}

export async function listRecordingBackups(): Promise<StoredRecordingMeta[]> {
  if (!isIndexedDbAvailable()) return [];
  const db = await openDatabase();
  try {
    const items = await runTx(db, [STORE_RECORDINGS], "readonly", async (tx) => {
      return (await reqToPromise(
        tx.objectStore(STORE_RECORDINGS).getAll()
      )) as StoredRecordingMeta[];
    });
    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } finally {
    db.close();
  }
}

export async function assembleRecordingBlob(
  recordingId: string
): Promise<{ meta: StoredRecordingMeta; blob: Blob } | null> {
  const db = await openDatabase();
  try {
    return await runTx(
      db,
      [STORE_RECORDINGS, STORE_CHUNKS],
      "readonly",
      async (tx) => {
        const meta = (await reqToPromise(
          tx.objectStore(STORE_RECORDINGS).get(recordingId)
        )) as StoredRecordingMeta | undefined;
        if (!meta) return null;

        const index = tx.objectStore(STORE_CHUNKS).index("recordingId");
        const chunks = (await reqToPromise(
          index.getAll(recordingId)
        )) as StoredChunk[];

        chunks.sort((a, b) => a.index - b.index);
        const blob = new Blob(
          chunks.map((c) => c.blob),
          { type: meta.mimeType || "audio/webm" }
        );
        return { meta, blob };
      }
    );
  } finally {
    db.close();
  }
}

export async function deleteRecordingBackup(
  recordingId: string
): Promise<void> {
  const db = await openDatabase();
  try {
    await runTx(
      db,
      [STORE_RECORDINGS, STORE_CHUNKS],
      "readwrite",
      async (tx) => {
        await reqToPromise(
          tx.objectStore(STORE_RECORDINGS).delete(recordingId)
        );
        const chunkStore = tx.objectStore(STORE_CHUNKS);
        const index = chunkStore.index("recordingId");
        const chunkKeys = (await reqToPromise(
          index.getAllKeys(recordingId)
        )) as IDBValidKey[];
        for (const key of chunkKeys) {
          await reqToPromise(chunkStore.delete(key));
        }
      }
    );
  } finally {
    db.close();
  }
}
