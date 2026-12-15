import { Prisma } from '@prisma/client';

export type SessionRevocationListener = (
  userIds: readonly string[],
) => void | Promise<void>;

export type SchoolDeactivationListener = (
  schoolId: string,
) => void | Promise<void>;

const revocationListeners = new Set<SessionRevocationListener>();
const schoolDeactivationListeners = new Set<SchoolDeactivationListener>();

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
 * Registers a post-commit listener invoked when a school is deactivated so
 * school-scoped sockets/rooms are revoked without affecting other active schools.
 */
export function registerSchoolDeactivationListener(
  listener: SchoolDeactivationListener,
): () => void {
  schoolDeactivationListeners.add(listener);
  return () => {
    schoolDeactivationListeners.delete(listener);
  };
}

/**
 * Notifies registered listeners AFTER a school deactivation commits.
 */
export function notifySchoolDeactivated(schoolId: string): void {
  if (!schoolId || typeof schoolId !== 'string') return;
  for (const listener of schoolDeactivationListeners) {
    try {
      const result = listener(schoolId);
      if (result && typeof (result as Promise<void>).catch === 'function') {
        (result as Promise<void>).catch(() => {
          // Best-effort post-commit notification; DB school.isActive remains authoritative.
        });
      }
    } catch {
      // Best-effort post-commit notification; DB school.isActive remains authoritative.
    }
  }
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

