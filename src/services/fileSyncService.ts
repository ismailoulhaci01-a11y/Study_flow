import { BackupSnapshot } from '../types';

export interface FileStorageStatus {
  available: boolean;
  filePath: string;
  updatedAt: string | null;
  sizeBytes: number;
}

export async function fetchProjectFileSnapshot(): Promise<{
  available: boolean;
  exists: boolean;
  data: BackupSnapshot | null;
  updatedAt: string | null;
}> {
  try {
    const res = await fetch('/api/storage', { cache: 'no-store' });
    if (!res.ok) {
      return { available: false, exists: false, data: null, updatedAt: null };
    }
    const json = (await res.json()) as {
      exists?: boolean;
      data?: BackupSnapshot | null;
      updatedAt?: string | null;
    };
    return {
      available: true,
      exists: Boolean(json.exists),
      data: json.data ?? null,
      updatedAt: json.updatedAt ?? null,
    };
  } catch {
    return { available: false, exists: false, data: null, updatedAt: null };
  }
}

export async function saveProjectFileSnapshot(
  snapshot: BackupSnapshot
): Promise<{ ok: boolean; updatedAt?: string; sizeBytes?: number }> {
  try {
    const res = await fetch('/api/storage', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(snapshot),
    });
    if (!res.ok) return { ok: false };
    const json = (await res.json()) as {
      ok?: boolean;
      updatedAt?: string;
      sizeBytes?: number;
    };
    return { ok: Boolean(json.ok), updatedAt: json.updatedAt, sizeBytes: json.sizeBytes };
  } catch {
    return { ok: false };
  }
}

export async function createProjectFolderBackup(snapshot: BackupSnapshot): Promise<string | null> {
  try {
    const res = await fetch('/api/storage/backup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(snapshot),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { fileName?: string };
    return json.fileName ?? null;
  } catch {
    return null;
  }
}

export async function fetchProjectStorageInfo(): Promise<FileStorageStatus> {
  try {
    const res = await fetch('/api/storage/info', { cache: 'no-store' });
    if (!res.ok) {
      return { available: false, filePath: 'data/studyflow-db.json', updatedAt: null, sizeBytes: 0 };
    }
    const json = (await res.json()) as {
      filePath?: string;
      updatedAt?: string | null;
      sizeBytes?: number;
    };
    return {
      available: true,
      filePath: json.filePath ?? 'data/studyflow-db.json',
      updatedAt: json.updatedAt ?? null,
      sizeBytes: json.sizeBytes ?? 0,
    };
  } catch {
    return { available: false, filePath: 'data/studyflow-db.json', updatedAt: null, sizeBytes: 0 };
  }
}
