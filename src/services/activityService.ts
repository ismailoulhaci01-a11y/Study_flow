import { db, generateId } from '../db/database';
import { ActivityAction, ActivityLog } from '../types';

export interface LogActivityInput {
  action: ActivityAction;
  description: string;
  moduleId?: string | null;
  sessionId?: string | null;
  oldValue?: Record<string, unknown> | null;
  newValue?: Record<string, unknown> | null;
  reason?: string;
}

export async function logActivity(input: LogActivityInput): Promise<ActivityLog> {
  const entry: ActivityLog = {
    id: generateId('act'),
    action: input.action,
    moduleId: input.moduleId ?? null,
    sessionId: input.sessionId ?? null,
    description: input.description,
    oldValue: input.oldValue ?? null,
    newValue: input.newValue ?? null,
    reason: input.reason,
    timestamp: new Date().toISOString(),
  };
  await db.activityLogs.put(entry);
  return entry;
}
