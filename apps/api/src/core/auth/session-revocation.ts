import { Prisma } from '@prisma/client';

export type SessionRevocationListener = (
  userIds: readonly string[],
) => void | Promise<void>;

export type SchoolRevocationListener = (
  schoolId: string,
  maxAuthSeq?: number,
) => void | Promise<void>;

let socketAuthSeq = 0;

/**
 * Monotonic sequence used to distinguish WebSocket connections authenticated
 * before vs. after a school-disable / re-enable transition.
 */
export function nextSocketAuthSeq(): number {
  socketAuthSeq += 1;
  return socketAuthSeq;
}

const revocationListeners = new Set<SessionRevocationListener>();
const schoolRevocationListeners = new Set<SchoolRevocationListener>();

/**
 * Registers a post-commit listener (e.g. WebSocket gateway) to disconnect active
 * sessions immediately after tokenVersion has been incremented in the database.
 */
export function registerSessionRevocationListener(
  listener: SessionRevocationListener,
): () => void {
  revocationListeners.add(listener);
  return () => {
    revocationListeners.delete(listener);
  };
}

/**
 * Notifies registered listeners AFTER a Prisma transaction commits.
 * Must never be called before commit so rolled-back mutations do not disconnect clients.
 */
export function notifyUsersRevoked(userIds: Iterable<string>): void {
  const uniqueIds = Array.from(
    new Set(Array.from(userIds).filter((id) => typeof id === 'string' && id.length > 0)),
  );
  if (uniqueIds.length === 0) return;

  for (const listener of revocationListeners) {
    try {
      const result = listener(uniqueIds);
      if (result && typeof (result as Promise<void>).catch === 'function') {
        (result as Promise<void>).catch(() => {
          // Best-effort post-commit notification; DB tokenVersion remains authoritative.
        });
      }
    } catch {
      // Best-effort post-commit notification; DB tokenVersion remains authoritative.
    }
  }
}

export function registerSchoolRevocationListener(
  listener: SchoolRevocationListener,
): () => void {
  schoolRevocationListeners.add(listener);
  return () => {
    schoolRevocationListeners.delete(listener);
  };
}

/**
 * Notifies registered listeners AFTER a school has been disabled so school-scoped
 * WebSocket sessions are disconnected without revoking tokens for other schools.
 */
export function notifySchoolDisabled(schoolId: string, maxAuthSeq?: number): void {
  const normalized = typeof schoolId === 'string' ? schoolId.trim() : '';
  if (!normalized) return;

  for (const listener of schoolRevocationListeners) {
    try {
      const result = listener(normalized, maxAuthSeq);
      if (result && typeof (result as Promise<void>).catch === 'function') {
        (result as Promise<void>).catch(() => {
          // Best-effort post-commit notification; DB isActive remains authoritative.
        });
      }
    } catch {
      // Best-effort post-commit notification; DB isActive remains authoritative.
    }
  }
}

/**
 * Increments tokenVersion for a single user within an active Prisma transaction.
 */
export async function revokeUserSessionsTx(
  tx: Prisma.TransactionClient,
  userId: string,
): Promise<string[]> {
  return revokeUsersSessionsTx(tx, [userId]);
}

/**
 * Increments tokenVersion for a deduplicated set of users within an active Prisma transaction.
 */
export async function revokeUsersSessionsTx(
  tx: Prisma.TransactionClient,
  userIds: Iterable<string>,
): Promise<string[]> {
  const uniqueIds = Array.from(
    new Set(Array.from(userIds).filter((id) => typeof id === 'string' && id.length > 0)),
  );
  if (uniqueIds.length === 0) {
    return [];
  }

  await tx.user.updateMany({
    where: { id: { in: uniqueIds } },
    data: { tokenVersion: { increment: 1 } },
  });

  return uniqueIds;
}

/**
 * Increments tokenVersion for every user in `schoolId` currently assigned to `customRoleId`,
 * within the caller's Prisma transaction.
 */
export async function revokeCustomRoleUsersTx(
  tx: Prisma.TransactionClient,
  schoolId: string,
  customRoleId: string,
): Promise<string[]> {
  const assignments = await tx.schoolMembershipCustomRole.findMany({
    where: {
      customRoleId,
      membership: { schoolId },
    },
    select: {
      membership: {
        select: { userId: true },
      },
    },
  });

  const userIds = assignments.map((a) => a.membership.userId);
  return revokeUsersSessionsTx(tx, userIds);
}

