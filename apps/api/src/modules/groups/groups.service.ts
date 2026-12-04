import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { GroupType, SchoolRole } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CommunicationGateway } from '../communication/communication.gateway';
import {
  AddGroupMembersDto,
  CreateGroupDto,
  CreateGroupPostDto,
  CreatePostCommentDto,
  UpdatePostSettingsDto,
} from './dto/groups.dto';

const ADMIN_ROLES: SchoolRole[] = [
  SchoolRole.SCHOOL_ADMIN,
  SchoolRole.VICE_PRINCIPAL,
];

@Injectable()
export class GroupsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly communicationGateway: CommunicationGateway,
  ) {}

  async createGroup(schoolId: string, creatorUserId: string, dto: CreateGroupDto) {
    if (dto.classroomId) {
      const classroom = await this.prisma.classroom.findFirst({
        where: { id: dto.classroomId, schoolId },
      });
      if (!classroom) {
        throw new BadRequestException('Invalid classroomId for this school');
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const group = await tx.group.create({
        data: {
          schoolId,
          name: dto.name.trim(),
          description: dto.description?.trim(),
          type: dto.type ?? GroupType.CLASS,
          classroomId: dto.classroomId ?? null,
          parentsVisible: dto.parentsVisible ?? true,
        },
      });

      await tx.groupMember.create({
        data: {
          groupId: group.id,
          userId: creatorUserId,
          canPost: true,
        },
      });

      if (dto.classroomId && (dto.autoEnrollClassroomStudents ?? true)) {
        const students = await tx.studentProfile.findMany({
          where: { schoolId, classroomId: dto.classroomId },
          select: { userId: true },
        });
        const otherStudents = students.filter((s) => s.userId !== creatorUserId);
        if (otherStudents.length > 0) {
          await tx.groupMember.createMany({
            data: otherStudents.map((s) => ({
              groupId: group.id,
              userId: s.userId,
              canPost: false,
            })),
            skipDuplicates: true,
          });
        }
      }

      return group;
    });
  }

  async addMembers(schoolId: string, groupId: string, dto: AddGroupMembersDto) {
    const group = await this.prisma.group.findFirst({
      where: { id: groupId, schoolId },
    });
    if (!group) {
      throw new NotFoundException('Group not found');
    }

    const memberships = await this.prisma.schoolMembership.findMany({
      where: {
        schoolId,
        userId: { in: dto.userIds },
        isActive: true,
      },
      select: { userId: true },
    });

    const validUserIds = memberships.map((m) => m.userId);
    if (validUserIds.length === 0) {
      throw new BadRequestException('No valid school members found in userIds');
    }

    await this.prisma.groupMember.createMany({
      data: validUserIds.map((userId) => ({
        groupId,
        userId,
        canPost: dto.canPost ?? false,
      })),
      skipDuplicates: true,
    });

    return { addedCount: validUserIds.length };
  }

  async listGroups(
    schoolId: string,
    userId: string,
    schoolRoles: SchoolRole[],
    studentProfileId?: string,
  ) {
    const isAdmin = schoolRoles.some((r) => ADMIN_ROLES.includes(r));
    if (isAdmin) {
      const groups = await this.prisma.group.findMany({
        where: { schoolId },
        include: {
          classroom: { include: { grade: true } },
          _count: { select: { members: true, posts: true } },
          members: { where: { userId }, select: { lastReadAt: true } },
          posts: {
            take: 1,
            orderBy: { createdAt: 'desc' },
            select: {
              content: true,
              createdAt: true,
              author: { select: { fullName: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      });
      return this.attachUnreadCounts(groups);
    }

    // Check if parent: include groups of linked children (or selected child) where parentsVisible = true
    let childUserIds: string[] = [];
    if (schoolRoles.includes(SchoolRole.PARENT)) {
      const links = await this.prisma.parentStudentLink.findMany({
        where: {
          schoolId,
          parentUserId: userId,
          ...(studentProfileId ? { studentProfileId } : {}),
        },
        include: { studentProfile: { select: { userId: true } } },
      });
      childUserIds = links.map((l) => l.studentProfile.userId);
    }

    const groups = await this.prisma.group.findMany({
      where: {
        schoolId,
        OR: [
          { members: { some: { userId } } },
          ...(childUserIds.length > 0
            ? [
                {
                  parentsVisible: true,
                  members: { some: { userId: { in: childUserIds } } },
                },
              ]
            : []),
        ],
      },
      include: {
        classroom: { include: { grade: true } },
        _count: { select: { members: true, posts: true } },
        members: { where: { userId }, select: { lastReadAt: true } },
        posts: {
          take: 1,
          orderBy: { createdAt: 'desc' },
          select: {
            content: true,
            createdAt: true,
            author: { select: { fullName: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    return this.attachUnreadCounts(groups);
  }

  private async attachUnreadCounts<
    T extends {
      id: string;
      _count: { posts: number };
      members: { lastReadAt: Date | null }[];
    },
  >(groups: T[]) {
    return Promise.all(
      groups.map(async ({ members, ...g }) => {
        const lastReadAt = members[0]?.lastReadAt ?? null;
        const unreadCount = lastReadAt
          ? await this.prisma.groupPost.count({
              where: { groupId: g.id, createdAt: { gt: lastReadAt } },
            })
          : g._count.posts;
        return { ...g, unreadCount };
      }),
    );
  }

  async markGroupRead(schoolId: string, groupId: string, userId: string) {
    const group = await this.prisma.group.findFirst({
      where: { id: groupId, schoolId },
      select: { id: true },
    });
    if (!group) {
      throw new NotFoundException('Group not found');
    }
    const now = new Date();
    await this.prisma.groupMember.upsert({
      where: { groupId_userId: { groupId, userId } },
      update: { lastReadAt: now },
      create: { groupId, userId, canPost: false, lastReadAt: now },
    });
    return { ok: true, lastReadAt: now };
  }

  async getPosts(
    schoolId: string,
    groupId: string,
    userId: string,
    schoolRoles: SchoolRole[],
  ) {
    await this.ensureGroupAccess(schoolId, groupId, userId, schoolRoles);

    return this.prisma.groupPost.findMany({
      where: { schoolId, groupId },
      include: {
        author: { select: { id: true, fullName: true, username: true } },
        _count: { select: { comments: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createPost(
    schoolId: string,
    groupId: string,
    userId: string,
    schoolRoles: SchoolRole[],
    dto: CreateGroupPostDto,
  ) {
    const group = await this.prisma.group.findFirst({
      where: { id: groupId, schoolId },
    });
    if (!group) {
      throw new NotFoundException('Group not found');
    }

    const isAdmin = schoolRoles.some((r) => ADMIN_ROLES.includes(r));
    if (!isAdmin) {
      const member = await this.prisma.groupMember.findUnique({
        where: { groupId_userId: { groupId, userId } },
      });
      if (!member || !member.canPost) {
        throw new ForbiddenException(
          'Only teachers or admins with posting permission can publish in this channel',
        );
      }
    }

    const created = await this.prisma.groupPost.create({
      data: {
        schoolId,
        groupId,
        authorId: userId,
        content: dto.content.trim(),
        allowComments: dto.allowComments ?? true,
        isPinned: dto.isPinned ?? false,
      },
      include: {
        author: { select: { id: true, fullName: true, username: true } },
        _count: { select: { comments: true } },
      },
    });
    this.communicationGateway.emitGroupPost(groupId, created);
    return created;
  }

  async updatePostSettings(
    schoolId: string,
    postId: string,
    userId: string,
    schoolRoles: SchoolRole[],
    dto: UpdatePostSettingsDto,
  ) {
    const post = await this.prisma.groupPost.findFirst({
      where: { id: postId, schoolId },
    });
    if (!post) {
      throw new NotFoundException('Post not found');
    }

    const canModerate =
      post.authorId === userId ||
      schoolRoles.some((r) => [...ADMIN_ROLES, SchoolRole.SUPERVISOR].includes(r));

    if (!canModerate) {
      throw new ForbiddenException('Not allowed to update this post');
    }

    return this.prisma.groupPost.update({
      where: { id: postId },
      data: {
        allowComments: dto.allowComments ?? post.allowComments,
        isPinned: dto.isPinned ?? post.isPinned,
      },
    });
  }

  async updateGroup(
    schoolId: string,
    groupId: string,
    dto: { name?: string; description?: string },
  ) {
    const group = await this.prisma.group.findFirst({
      where: { id: groupId, schoolId },
    });
    if (!group) {
      throw new NotFoundException('Group not found');
    }
    return this.prisma.group.update({
      where: { id: groupId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description.trim() || null }
          : {}),
      },
    });
  }

  async deleteGroup(schoolId: string, groupId: string) {
    await this.prisma.group.deleteMany({
      where: { id: groupId, schoolId },
    });
    return { success: true };
  }

  async listMembers(schoolId: string, groupId: string) {
    const group = await this.prisma.group.findFirst({
      where: { id: groupId, schoolId },
    });
    if (!group) {
      throw new NotFoundException('Group not found');
    }
    return this.prisma.groupMember.findMany({
      where: { groupId },
      include: {
        user: { select: { id: true, fullName: true, username: true } },
      },
      orderBy: [{ canPost: 'desc' }, { user: { fullName: 'asc' } }],
    });
  }

  async updateMemberPermission(
    schoolId: string,
    groupId: string,
    userId: string,
    canPost: boolean,
  ) {
    const group = await this.prisma.group.findFirst({
      where: { id: groupId, schoolId },
    });
    if (!group) {
      throw new NotFoundException('Group not found');
    }
    return this.prisma.groupMember.update({
      where: { groupId_userId: { groupId, userId } },
      data: { canPost },
      include: {
        user: { select: { id: true, fullName: true, username: true } },
      },
    });
  }

  async removeMember(schoolId: string, groupId: string, userId: string) {
    const group = await this.prisma.group.findFirst({
      where: { id: groupId, schoolId },
    });
    if (!group) {
      throw new NotFoundException('Group not found');
    }
    await this.prisma.groupMember.deleteMany({
      where: { groupId, userId },
    });
    return { success: true };
  }

  async updatePost(
    schoolId: string,
    postId: string,
    userId: string,
    schoolRoles: SchoolRole[],
    content: string,
  ) {
    const post = await this.prisma.groupPost.findFirst({
      where: { id: postId, schoolId },
    });
    if (!post) {
      throw new NotFoundException('Post not found');
    }
    const canModerate =
      post.authorId === userId ||
      schoolRoles.some((r) => [...ADMIN_ROLES, SchoolRole.SUPERVISOR].includes(r));
    if (!canModerate) {
      throw new ForbiddenException('Not allowed to edit this post');
    }
    return this.prisma.groupPost.update({
      where: { id: postId },
      data: { content: content.trim() },
    });
  }

  async deletePost(
    schoolId: string,
    postId: string,
    userId: string,
    schoolRoles: SchoolRole[],
  ) {
    const post = await this.prisma.groupPost.findFirst({
      where: { id: postId, schoolId },
    });
    if (!post) {
      throw new NotFoundException('Post not found');
    }
    const canModerate =
      post.authorId === userId ||
      schoolRoles.some((r) => [...ADMIN_ROLES, SchoolRole.SUPERVISOR].includes(r));
    if (!canModerate) {
      throw new ForbiddenException('Not allowed to delete this post');
    }
    await this.prisma.groupPost.delete({ where: { id: postId } });
    return { success: true };
  }

  async listComments(
    schoolId: string,
    postId: string,
    userId: string,
    schoolRoles: SchoolRole[],
  ) {
    const post = await this.prisma.groupPost.findFirst({
      where: { id: postId, schoolId },
    });
    if (!post) {
      throw new NotFoundException('Post not found');
    }

    await this.ensureGroupAccess(schoolId, post.groupId, userId, schoolRoles);

    return this.prisma.postComment.findMany({
      where: { postId },
      include: {
        author: { select: { id: true, fullName: true, username: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  async addComment(
    schoolId: string,
    postId: string,
    userId: string,
    schoolRoles: SchoolRole[],
    dto: CreatePostCommentDto,
  ) {
    const post = await this.prisma.groupPost.findFirst({
      where: { id: postId, schoolId },
    });
    if (!post) {
      throw new NotFoundException('Post not found');
    }

    const member = await this.ensureGroupAccess(
      schoolId,
      post.groupId,
      userId,
      schoolRoles,
    );

    if (member?.isMuted) {
      throw new ForbiddenException('You are muted in this group');
    }

    const isModerator =
      member?.canPost || schoolRoles.some((r) => ADMIN_ROLES.includes(r));

    if (!post.allowComments && !isModerator) {
      throw new ForbiddenException('Comments are locked on this post');
    }

    const created = await this.prisma.postComment.create({
      data: {
        postId,
        authorId: userId,
        content: dto.content.trim(),
      },
      include: {
        author: { select: { id: true, fullName: true, username: true } },
      },
    });
    this.communicationGateway.emitGroupComment(post.groupId, postId, created);
    return created;
  }

  async updateComment(
    schoolId: string,
    commentId: string,
    userId: string,
    schoolRoles: SchoolRole[],
    content: string,
  ) {
    const comment = await this.prisma.postComment.findFirst({
      where: { id: commentId, post: { schoolId } },
    });
    if (!comment) {
      throw new NotFoundException('Comment not found');
    }
    const canEdit =
      comment.authorId === userId ||
      schoolRoles.some((r) => [...ADMIN_ROLES, SchoolRole.SUPERVISOR].includes(r));
    if (!canEdit) {
      throw new ForbiddenException('Not allowed to edit this comment');
    }
    return this.prisma.postComment.update({
      where: { id: commentId },
      data: { content: content.trim() },
      include: {
        author: { select: { id: true, fullName: true, username: true } },
      },
    });
  }

  async deleteComment(
    schoolId: string,
    commentId: string,
    userId: string,
    schoolRoles: SchoolRole[],
  ) {
    const comment = await this.prisma.postComment.findFirst({
      where: { id: commentId, post: { schoolId } },
    });
    if (!comment) {
      throw new NotFoundException('Comment not found');
    }
    const canDelete =
      comment.authorId === userId ||
      schoolRoles.some((r) => [...ADMIN_ROLES, SchoolRole.SUPERVISOR].includes(r));
    if (!canDelete) {
      throw new ForbiddenException('Not allowed to delete this comment');
    }
    await this.prisma.postComment.delete({ where: { id: commentId } });
    return { success: true };
  }

  private async ensureGroupAccess(
    schoolId: string,
    groupId: string,
    userId: string,
    schoolRoles: SchoolRole[],
  ) {
    const group = await this.prisma.group.findFirst({
      where: { id: groupId, schoolId },
    });
    if (!group) {
      throw new NotFoundException('Group not found');
    }

    const isAdmin = schoolRoles.some((r) => ADMIN_ROLES.includes(r));
    const member = await this.prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId } },
    });

    if (isAdmin || member) {
      return member;
    }

    if (schoolRoles.includes(SchoolRole.PARENT) && group.parentsVisible) {
      const childLink = await this.prisma.parentStudentLink.findFirst({
        where: {
          schoolId,
          parentUserId: userId,
          studentProfile: {
            user: {
              groupMemberships: { some: { groupId } },
            },
          },
        },
      });
      if (childLink) {
        return null;
      }
    }

    throw new ForbiddenException('You do not have access to this group');
  }
}
