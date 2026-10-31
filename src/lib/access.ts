import { and, eq, or, sql, type SQL } from 'drizzle-orm';
import type { AnyColumn } from 'drizzle-orm';
import type { Database } from '../db';
import { resourcePermissions, testRunEntries } from '../db/schema';
import type { PermissionLevel, ResourceType, User, Visibility } from '../types';

export interface AccessSubject {
  id: number;
  orgId: number;
  visibility: Visibility;
  ownerId: number | null;
}

export function orgEq(column: AnyColumn, user: User | null): SQL {
  if (!user) return sql`1 = 0`;
  return eq(column, user.orgId);
}

export function readableWhere(
  idColumn: AnyColumn,
  orgColumn: AnyColumn,
  visibilityColumn: AnyColumn,
  ownerColumn: AnyColumn,
  user: User | null,
  resourceType: ResourceType,
): SQL {
  if (!user) return sql`1 = 0`;
  const inOrg = eq(orgColumn, user.orgId);
  if (user.role === 'admin' || user.role === 'manager') return inOrg;
  return and(
    inOrg,
    or(
      eq(visibilityColumn, 'public'),
      eq(ownerColumn, user.id),
      sql`EXISTS (
        SELECT 1 FROM resource_permissions
        WHERE resource_permissions.org_id = ${user.orgId}
          AND resource_permissions.resource_type = ${resourceType}
          AND resource_permissions.resource_id = ${idColumn}
          AND resource_permissions.user_id = ${user.id}
      )`,
    ),
  ) as SQL;
}

export function entryScope(user: User | null): SQL {
  if (!user) return sql`1 = 0`;
  if (user.role === 'admin' || user.role === 'manager') return eq(testRunEntries.orgId, user.orgId);
  return and(
    eq(testRunEntries.orgId, user.orgId),
    sql`EXISTS (
      SELECT 1 FROM test_suites
      WHERE test_suites.id = ${testRunEntries.testSuiteId}
        AND test_suites.org_id = ${user.orgId}
        AND (
          test_suites.visibility = 'public'
          OR test_suites.created_by = ${user.id}
          OR EXISTS (
            SELECT 1 FROM resource_permissions
            WHERE resource_permissions.org_id = ${user.orgId}
              AND resource_permissions.resource_type = 'test_suite'
              AND resource_permissions.resource_id = test_suites.id
              AND resource_permissions.user_id = ${user.id}
          )
        )
    )`,
  ) as SQL;
}

export async function permissionFor(
  db: Database,
  user: User,
  resourceType: ResourceType,
  resourceId: number,
): Promise<PermissionLevel | null> {
  const [row] = await db
    .select({ permissionLevel: resourcePermissions.permissionLevel })
    .from(resourcePermissions)
    .where(and(
      eq(resourcePermissions.orgId, user.orgId),
      eq(resourcePermissions.resourceType, resourceType),
      eq(resourcePermissions.resourceId, resourceId),
      eq(resourcePermissions.userId, user.id),
    ))
    .limit(1);
  return (row?.permissionLevel as PermissionLevel | undefined) ?? null;
}

export function canRead(user: User, resource: AccessSubject, grant: PermissionLevel | null): boolean {
  if (user.orgId !== resource.orgId || user.status !== 'active') return false;
  if (user.role === 'admin' || user.role === 'manager') return true;
  if (resource.visibility === 'public') return true;
  if (resource.ownerId === user.id) return true;
  return grant === 'read' || grant === 'write' || grant === 'manage';
}

export function canWrite(user: User, resource: AccessSubject, grant: PermissionLevel | null): boolean {
  if (!canRead(user, resource, grant)) return false;
  if (user.role === 'viewer') return false;
  if (user.role === 'admin' || user.role === 'manager') return true;
  if (resource.ownerId === user.id) return true;
  if (resource.visibility === 'public' && user.role === 'tester') return true;
  return grant === 'write' || grant === 'manage';
}

export function canManage(user: User, resource: AccessSubject, grant: PermissionLevel | null): boolean {
  if (user.orgId !== resource.orgId || user.status !== 'active') return false;
  if (user.role === 'admin' || user.role === 'manager') return true;
  if (resource.ownerId === user.id) return true;
  return grant === 'manage';
}

export async function replaceGrants(
  db: Database,
  orgId: number,
  resourceType: ResourceType,
  resourceId: number,
  grants: Array<{ userId: number; permissionLevel: PermissionLevel }>,
): Promise<void> {
  await db.delete(resourcePermissions).where(and(
    eq(resourcePermissions.orgId, orgId),
    eq(resourcePermissions.resourceType, resourceType),
    eq(resourcePermissions.resourceId, resourceId),
  ));
  if (grants.length === 0) return;
  await db.insert(resourcePermissions).values(grants.map((grant) => ({
    orgId,
    resourceType,
    resourceId,
    userId: grant.userId,
    permissionLevel: grant.permissionLevel,
  })));
}
