import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.resolve(DATA_DIR, 'studyflow-db.json');
const BACKUPS_DIR = path.resolve(DATA_DIR, 'backups');
const MAX_BACKUPS = 20;
const SAFE_BACKUP_NAME = /^studyflow-backup-[0-9T_-]+\.json$/;

function ensureDataDirs(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(BACKUPS_DIR)) {
    fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  }
}

interface SnapshotLike {
  app?: unknown;
  schemaVersion?: unknown;
  exportedAt?: unknown;
  modules?: unknown;
  sessions?: unknown;
  chapters?: unknown;
  exams?: unknown;
  studyLogs?: unknown;
  activityLogs?: unknown;
  achievements?: unknown;
  settings?: unknown;
}

function isValidSnapshot(body: unknown): body is SnapshotLike {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false;
  const data = body as SnapshotLike;
  if (data.app !== 'StudyFlow') return false;
  if (typeof data.schemaVersion !== 'number' || !Number.isInteger(data.schemaVersion)) return false;
  const requiredArrays: Array<keyof SnapshotLike> = [
    'modules',
    'sessions',
    'chapters',
    'exams',
    'studyLogs',
    'activityLogs',
    'achievements',
  ];
  for (const key of requiredArrays) {
    if (!Array.isArray(data[key])) return false;
  }
  return true;
}

function writeJsonAtomic(targetPath: string, payload: string): void {
  ensureDataDirs();
  const tmpPath = `${targetPath}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmpPath, payload, 'utf-8');
  fs.renameSync(tmpPath, targetPath);
}

function rotateBackups(): void {
  ensureDataDirs();
  const files = fs
    .readdirSync(BACKUPS_DIR)
    .filter((f) => SAFE_BACKUP_NAME.test(f))
    .sort()
    .reverse();

  if (files.length > MAX_BACKUPS) {
    for (const old of files.slice(MAX_BACKUPS)) {
      const resolved = path.resolve(BACKUPS_DIR, old);
      if (resolved.startsWith(BACKUPS_DIR + path.sep) && fs.existsSync(resolved)) {
        fs.unlinkSync(resolved);
      }
    }
  }
}

async function startServer(): Promise<void> {
  ensureDataDirs();

  const app = express();
  app.use(express.json({ limit: '15mb' }));

  // Health / storage info endpoint
  app.get('/api/storage/info', (_req, res) => {
    const exists = fs.existsSync(DB_FILE);
    const stat = exists ? fs.statSync(DB_FILE) : null;
    res.json({
      filePath: 'data/studyflow-db.json',
      backupsDir: 'data/backups',
      exists,
      sizeBytes: stat?.size ?? 0,
      updatedAt: stat?.mtime.toISOString() ?? null,
    });
  });

  // Read shared database file from the project folder
  app.get('/api/storage', (_req, res) => {
    try {
      if (!fs.existsSync(DB_FILE)) {
        res.json({ exists: false, data: null, updatedAt: null });
        return;
      }
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as unknown;
      if (!isValidSnapshot(parsed)) {
        res.status(422).json({ error: 'Stored file failed validation.' });
        return;
      }
      const stat = fs.statSync(DB_FILE);
      res.json({
        exists: true,
        data: parsed,
        updatedAt: stat.mtime.toISOString(),
        filePath: 'data/studyflow-db.json',
      });
    } catch {
      res.status(500).json({ error: 'Failed to read project data file.' });
    }
  });

  // Atomically save full StudyFlow snapshot into data/studyflow-db.json
  app.put('/api/storage', (req, res) => {
    try {
      if (!isValidSnapshot(req.body)) {
        res.status(400).json({ error: 'Invalid StudyFlow snapshot payload.' });
        return;
      }
      const normalized = JSON.stringify(req.body, null, 2);
      writeJsonAtomic(DB_FILE, normalized);
      const stat = fs.statSync(DB_FILE);
      res.json({
        ok: true,
        filePath: 'data/studyflow-db.json',
        sizeBytes: stat.size,
        updatedAt: stat.mtime.toISOString(),
      });
    } catch {
      res.status(500).json({ error: 'Failed to write project data file.' });
    }
  });

  // Create a timestamped backup file inside data/backups/
  app.post('/api/storage/backup', (req, res) => {
    try {
      let content: string | null = null;
      if (req.body && Object.keys(req.body).length > 0) {
        if (!isValidSnapshot(req.body)) {
          res.status(400).json({ error: 'Invalid backup payload.' });
          return;
        }
        content = JSON.stringify(req.body, null, 2);
      } else if (fs.existsSync(DB_FILE)) {
        content = fs.readFileSync(DB_FILE, 'utf-8');
      }

      if (!content) {
        res.status(400).json({ error: 'No data available to back up yet.' });
        return;
      }

      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const fileName = `studyflow-backup-${stamp}.json`;
      const target = path.resolve(BACKUPS_DIR, fileName);
      if (!target.startsWith(BACKUPS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid backup path.' });
        return;
      }

      writeJsonAtomic(target, content);
      rotateBackups();
      res.json({ ok: true, fileName: `data/backups/${fileName}` });
    } catch {
      res.status(500).json({ error: 'Failed to create project backup file.' });
    }
  });

  // List backup files inside data/backups/
  app.get('/api/storage/backups', (_req, res) => {
    try {
      ensureDataDirs();
      const items = fs
        .readdirSync(BACKUPS_DIR)
        .filter((f) => SAFE_BACKUP_NAME.test(f))
        .sort()
        .reverse()
        .map((fileName) => {
          const full = path.resolve(BACKUPS_DIR, fileName);
          const stat = fs.statSync(full);
          return {
            fileName,
            sizeBytes: stat.size,
            createdAt: stat.mtime.toISOString(),
          };
        });
      res.json({ backups: items });
    } catch {
      res.status(500).json({ error: 'Failed to list backup files.' });
    }
  });

  // Serve Vite middleware in dev, or built static dist in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`StudyFlow server listening on http://localhost:${PORT}`);
    console.log(`Project data file: ${DB_FILE}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start StudyFlow server:', err);
  process.exit(1);
});
