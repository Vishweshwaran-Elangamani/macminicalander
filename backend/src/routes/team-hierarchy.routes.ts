import { Router, type Response } from "express";
import {
  requireAuthenticatedUser,
  requireUser,
} from "../middleware/authentication.js";
import { UserModel } from "../models/user.model.js";
import {
  PracticeModel,
  StreamModel,
} from "../models/organization.models.js";
import { UserAssignmentModel } from "../models/user-workspace.models.js";

export const teamHierarchyRouter = Router();
teamHierarchyRouter.use(requireAuthenticatedUser, requireUser);

type CurrentUser = { userId: string };
type Level = "PRIMARY" | "SECONDARY" | "TERTIARY" | null;
type Assignment = {
  practiceId: string;
  streamId: string;
  assignmentLevel: Level;
};

function normalizedAssignments(document: any): Assignment[] {
  if (Array.isArray(document?.assignments) && document.assignments.length) {
    return document.assignments.map((item: any) => ({
      practiceId: String(item.practiceId ?? ""),
      streamId: String(item.streamId ?? ""),
      assignmentLevel:
        item.assignmentLevel === "PRIMARY" ||
        item.assignmentLevel === "SECONDARY" ||
        item.assignmentLevel === "TERTIARY"
          ? item.assignmentLevel
          : null,
    }));
  }
  return (document?.streamIds ?? []).map((streamId: string, index: number) => ({
    practiceId:
      document?.practiceIds?.[index] ?? document?.practiceIds?.[0] ?? "",
    streamId: String(streamId),
    assignmentLevel: null,
  }));
}

teamHierarchyRouter.get("/team-hierarchy", async (_request, response, next) => {
  try {
    const user = response.locals.currentUser as CurrentUser;
    const ownDocument: any = await UserAssignmentModel.findOne({
      userId: user.userId,
    }).lean();
    const ownAssignments = normalizedAssignments(ownDocument);
    const teamKeys = new Set(
      ownAssignments.map((item) => `${item.practiceId}:${item.streamId}`),
    );
    if (!teamKeys.size) {
      response.json({ teams: [] });
      return;
    }

    const assignmentDocuments = await UserAssignmentModel.find().lean();
    const relevantAssignments = assignmentDocuments.flatMap((document: any) =>
      normalizedAssignments(document)
        .filter((item) => teamKeys.has(`${item.practiceId}:${item.streamId}`))
        .map((item) => ({ ...item, userId: document.userId })),
    );
    const userIds = [...new Set(relevantAssignments.map((item) => item.userId))];
    const practiceIds = [
      ...new Set(relevantAssignments.map((item) => item.practiceId)),
    ];
    const streamIds = [
      ...new Set(relevantAssignments.map((item) => item.streamId)),
    ];
    const [users, practices, streams] = await Promise.all([
      UserModel.find(
        { userId: { $in: userIds }, role: "USER", status: "ACTIVE" },
        { passwordHash: 0 },
      )
        .sort({ fullName: 1 })
        .lean(),
      PracticeModel.find({ practiceId: { $in: practiceIds } }).lean(),
      StreamModel.find({ streamId: { $in: streamIds } }).lean(),
    ]);
    const userMap = new Map(users.map((item: any) => [item.userId, item]));
    const practiceMap = new Map(
      practices.map((item: any) => [item.practiceId, item]),
    );
    const streamMap = new Map(streams.map((item: any) => [item.streamId, item]));

    const teams = ownAssignments.map((ownAssignment) => {
      const members = relevantAssignments
        .filter(
          (item) =>
            item.practiceId === ownAssignment.practiceId &&
            item.streamId === ownAssignment.streamId &&
            userMap.has(item.userId),
        )
        .map((item) => {
          const member: any = userMap.get(item.userId);
          return {
            userId: member.userId,
            fullName: member.fullName,
            email: member.email,
            assignmentLevel: item.assignmentLevel,
            isCurrentUser: member.userId === user.userId,
          };
        });
      const classified = (level: Exclude<Level, null>) =>
        members.find((member) => member.assignmentLevel === level) ?? null;
      return {
        practiceId: ownAssignment.practiceId,
        practiceName:
          (practiceMap.get(ownAssignment.practiceId) as any)?.name ??
          "Unknown Practice",
        streamId: ownAssignment.streamId,
        streamName:
          (streamMap.get(ownAssignment.streamId) as any)?.name ??
          "Unknown Stream",
        currentUserLevel: ownAssignment.assignmentLevel,
        primary: classified("PRIMARY"),
        secondary: classified("SECONDARY"),
        tertiary: classified("TERTIARY"),
        members,
        memberCount: members.length,
      };
    });
    response.json({ teams });
  } catch (error) {
    next(error);
  }
});
