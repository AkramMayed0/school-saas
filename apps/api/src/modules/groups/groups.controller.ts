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
import { Roles } from '../../core/decorators/roles.decorator';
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
@Roles(
  SchoolRole.SCHOOL_ADMIN,
  SchoolRole.VICE_PRINCIPAL,
  SchoolRole.SUPERVISOR,
  SchoolRole.TEACHER,
  SchoolRole.PARENT,
  SchoolRole.STUDENT,
)
@Controller('groups')
export class GroupsController {
  constructor(private readonly groupsService: GroupsService) {}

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

  @Roles(
    SchoolRole.SCHOOL_ADMIN,
    SchoolRole.VICE_PRINCIPAL,
    SchoolRole.SUPERVISOR,
    SchoolRole.TEACHER,
  )
  @Post()
  createGroup(
    @Req() req: { schoolId: string },
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: CreateGroupDto,
  ) {
    return this.groupsService.createGroup(req.schoolId, user.userId, dto);
  }

  @Roles(
    SchoolRole.SCHOOL_ADMIN,
    SchoolRole.VICE_PRINCIPAL,
    SchoolRole.SUPERVISOR,
    SchoolRole.TEACHER,
  )
  @Post(':groupId/members')
  addMembers(
    @Req() req: { schoolId: string },
    @Param('groupId') groupId: string,
    @Body() dto: AddGroupMembersDto,
  ) {
    return this.groupsService.addMembers(req.schoolId, groupId, dto);
  }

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

  @Patch(':groupId/members/:userId')
  @Roles(SchoolRole.SCHOOL_ADMIN, SchoolRole.VICE_PRINCIPAL, SchoolRole.SUPERVISOR)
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

  @Delete(':groupId/members/:userId')
  @Roles(SchoolRole.SCHOOL_ADMIN, SchoolRole.VICE_PRINCIPAL, SchoolRole.SUPERVISOR)
  removeMember(
    @Req() req: { schoolId: string },
    @Param('groupId') groupId: string,
    @Param('userId') userId: string,
  ) {
    return this.groupsService.removeMember(req.schoolId, groupId, userId);
  }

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

  @Roles(
    SchoolRole.SCHOOL_ADMIN,
    SchoolRole.VICE_PRINCIPAL,
    SchoolRole.SUPERVISOR,
    SchoolRole.TEACHER,
  )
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

  @Patch(':groupId')
  @Roles(SchoolRole.SCHOOL_ADMIN, SchoolRole.VICE_PRINCIPAL, SchoolRole.SUPERVISOR)
  updateGroup(
    @Req() req: { schoolId: string },
    @Param('groupId') groupId: string,
    @Body() dto: UpdateGroupDto,
  ) {
    return this.groupsService.updateGroup(req.schoolId, groupId, dto);
  }

  @Delete(':groupId')
  @Roles(SchoolRole.SCHOOL_ADMIN, SchoolRole.VICE_PRINCIPAL)
  deleteGroup(@Req() req: { schoolId: string }, @Param('groupId') groupId: string) {
    return this.groupsService.deleteGroup(req.schoolId, groupId);
  }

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
