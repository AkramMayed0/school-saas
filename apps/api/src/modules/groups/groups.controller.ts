import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ModuleKey, SchoolRole } from '@prisma/client';
import { AuthUserPayload, CurrentUser } from '../../core/decorators/current-user.decorator';
import { RequireModule } from '../../core/decorators/require-module.decorator';
import { RequirePermission, Roles } from '../../core/decorators/roles.decorator';
import { JwtAuthGuard } from '../../core/guards/jwt-auth.guard';
import { ModuleAccessGuard } from '../../core/guards/module-access.guard';
import { RolesGuard } from '../../core/guards/roles.guard';
import {
  AddGroupMembersDto,
  CreateGroupDto,
  CreateGroupPostDto,
  CreatePostCommentDto,
  UpdateGroupDto,
  UpdateGroupMemberPostPermissionDto,
  UpdateGroupPostDto,
  UpdatePostSettingsDto,
} from './dto/groups.dto';
import { GroupsService } from './groups.service';

@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@RequireModule(ModuleKey.GROUPS)
@Controller('groups')
export class GroupsController {
  constructor(private readonly groupsService: GroupsService) {}

  @Roles(SchoolRole.PARENT, SchoolRole.STUDENT)
  @RequirePermission('groups.view')
  @Get()
  listGroups(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
    @Query('studentProfileId') studentProfileId?: string,
  ) {
    return this.groupsService.listGroups(
      req.schoolId,
      user.userId,
      req.schoolRoles,
      studentProfileId,
    );
  }

  @RequirePermission('groups.manage')
  @Post()
  createGroup(
    @Req() req: { schoolId: string },
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: CreateGroupDto,
  ) {
    return this.groupsService.createGroup(req.schoolId, user.userId, dto);
  }

  @RequirePermission('groups.manage')
  @Post(':groupId/members')
  addMembers(
    @Req() req: { schoolId: string },
    @Param('groupId') groupId: string,
    @Body() dto: AddGroupMembersDto,
  ) {
    return this.groupsService.addMembers(req.schoolId, groupId, dto);
  }

  @Roles(SchoolRole.PARENT, SchoolRole.STUDENT)
  @RequirePermission('groups.view')
  @Get(':groupId/members')
  listMembers(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
    @Param('groupId') groupId: string,
  ) {
    return this.groupsService.listMembers(
      req.schoolId,
      groupId,
      user.userId,
      req.schoolRoles,
    );
  }

  @Roles(SchoolRole.PARENT, SchoolRole.STUDENT)
  @RequirePermission('groups.view')
  @Post(':groupId/read')
  markGroupRead(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @Param('groupId') groupId: string,
    @CurrentUser() user: AuthUserPayload,
  ) {
    return this.groupsService.markGroupRead(
      req.schoolId,
      groupId,
      user.userId,
      req.schoolRoles,
    );
  }

  @RequirePermission('groups.manage')
  @Patch(':groupId/members/:userId')
  updateMemberPermission(
    @Req() req: { schoolId: string },
    @Param('groupId') groupId: string,
    @Param('userId') userId: string,
    @Body() dto: UpdateGroupMemberPostPermissionDto,
  ) {
    return this.groupsService.updateMemberPermission(
      req.schoolId,
      groupId,
      userId,
      dto.canPost,
    );
  }

  @RequirePermission('groups.manage')
  @Delete(':groupId/members/:userId')
  removeMember(
    @Req() req: { schoolId: string },
    @Param('groupId') groupId: string,
    @Param('userId') userId: string,
  ) {
    return this.groupsService.removeMember(req.schoolId, groupId, userId);
  }

  @Roles(SchoolRole.PARENT, SchoolRole.STUDENT)
  @RequirePermission('groups.view')
  @Get(':groupId/posts')
  getPosts(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
    @Param('groupId') groupId: string,
  ) {
    return this.groupsService.getPosts(
      req.schoolId,
      groupId,
      user.userId,
      req.schoolRoles,
    );
  }

  @RequirePermission('groups.post', 'groups.manage')
  @Post(':groupId/posts')
  createPost(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
    @Param('groupId') groupId: string,
    @Body() dto: CreateGroupPostDto,
  ) {
    return this.groupsService.createPost(
      req.schoolId,
      groupId,
      user.userId,
      req.schoolRoles,
      dto,
    );
  }

  @RequirePermission('groups.manage')
  @Patch(':groupId')
  updateGroup(
    @Req() req: { schoolId: string },
    @Param('groupId') groupId: string,
    @Body() dto: UpdateGroupDto,
  ) {
    return this.groupsService.updateGroup(req.schoolId, groupId, dto);
  }

  @RequirePermission('groups.manage')
  @Delete(':groupId')
  deleteGroup(@Req() req: { schoolId: string }, @Param('groupId') groupId: string) {
    return this.groupsService.deleteGroup(req.schoolId, groupId);
  }

  @RequirePermission('groups.post', 'groups.manage')
  @Patch('posts/:postId/settings')
  updatePostSettings(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
    @Param('postId') postId: string,
    @Body() dto: UpdatePostSettingsDto,
  ) {
    return this.groupsService.updatePostSettings(
      req.schoolId,
      postId,
      user.userId,
      req.schoolRoles,
      dto,
    );
  }

  @RequirePermission('groups.post', 'groups.manage')
  @Patch('posts/:postId')
  updatePost(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
    @Param('postId') postId: string,
    @Body() dto: UpdateGroupPostDto,
  ) {
    return this.groupsService.updatePost(
      req.schoolId,
      postId,
      user.userId,
      req.schoolRoles,
      dto.content,
    );
  }

  @RequirePermission('groups.post', 'groups.manage')
  @Delete('posts/:postId')
  deletePost(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
    @Param('postId') postId: string,
  ) {
    return this.groupsService.deletePost(
      req.schoolId,
      postId,
      user.userId,
      req.schoolRoles,
    );
  }

  @Roles(SchoolRole.PARENT, SchoolRole.STUDENT)
  @RequirePermission('groups.view')
  @Get('posts/:postId/comments')
  listComments(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
    @Param('postId') postId: string,
  ) {
    return this.groupsService.listComments(
      req.schoolId,
      postId,
      user.userId,
      req.schoolRoles,
    );
  }

  @Roles(SchoolRole.PARENT, SchoolRole.STUDENT)
  @RequirePermission('groups.post', 'groups.manage')
  @Post('posts/:postId/comments')
  addComment(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
    @Param('postId') postId: string,
    @Body() dto: CreatePostCommentDto,
  ) {
    return this.groupsService.addComment(
      req.schoolId,
      postId,
      user.userId,
      req.schoolRoles,
      dto,
    );
  }

  @Roles(SchoolRole.PARENT, SchoolRole.STUDENT)
  @RequirePermission('groups.post', 'groups.manage')
  @Patch('comments/:commentId')
  updateComment(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
    @Param('commentId') commentId: string,
    @Body() dto: CreatePostCommentDto,
  ) {
    return this.groupsService.updateComment(
      req.schoolId,
      commentId,
      user.userId,
      req.schoolRoles,
      dto.content,
    );
  }

  @Roles(SchoolRole.PARENT, SchoolRole.STUDENT)
  @RequirePermission('groups.post', 'groups.manage')
  @Delete('comments/:commentId')
  deleteComment(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
    @Param('commentId') commentId: string,
  ) {
    return this.groupsService.deleteComment(
      req.schoolId,
      commentId,
      user.userId,
      req.schoolRoles,
    );
  }
}
