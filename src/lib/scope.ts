import "server-only";
import type { Prisma } from "@prisma/client";
import type { AuthContext } from "./auth";

/**
 * Centralized server-side RBAC data scoping helper.
 * - COUNSELLOR: only students assigned to themselves.
 * - TEAM_LEAD: only students assigned to counsellors in their own team.
 * - MANAGER / ADMIN: all students.
 */
export function studentScopeWhere(ctx: Pick<AuthContext, "user">): Prisma.StudentWhereInput {
  if (ctx.user.role === "COUNSELLOR") {
    return { assignedToId: ctx.user.id };
  }
  if (ctx.user.role === "TEAM_LEAD") {
    return { assignedTo: { teamName: ctx.user.teamName } };
  }
  return {};
}

export function interactionScopeWhere(ctx: Pick<AuthContext, "user">): Prisma.InteractionWhereInput {
  if (ctx.user.role === "COUNSELLOR") {
    return { student: { assignedToId: ctx.user.id } };
  }
  if (ctx.user.role === "TEAM_LEAD") {
    return { student: { assignedTo: { teamName: ctx.user.teamName } } };
  }
  return {};
}

export function followUpScopeWhere(ctx: Pick<AuthContext, "user">): Prisma.FollowUpTaskWhereInput {
  if (ctx.user.role === "COUNSELLOR") {
    return { assignedToId: ctx.user.id };
  }
  if (ctx.user.role === "TEAM_LEAD") {
    return { student: { assignedTo: { teamName: ctx.user.teamName } } };
  }
  return {};
}

export function counsellorScopeWhere(ctx: Pick<AuthContext, "user">): Prisma.UserWhereInput {
  if (ctx.user.role === "COUNSELLOR") {
    return { id: ctx.user.id };
  }
  if (ctx.user.role === "TEAM_LEAD") {
    return { teamName: ctx.user.teamName };
  }
  return {};
}

export function canAccessStudent(
  ctx: Pick<AuthContext, "user">,
  student: { assignedToId: string | null; assignedTo?: { teamName: string } | null }
): boolean {
  if (ctx.user.role === "ADMIN" || ctx.user.role === "MANAGER") {
    return true;
  }
  if (ctx.user.role === "TEAM_LEAD") {
    return student.assignedTo?.teamName === ctx.user.teamName;
  }
  return student.assignedToId === ctx.user.id;
}
