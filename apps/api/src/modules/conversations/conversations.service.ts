import { AuthStore } from '../auth/auth.store.ts';
import { RealtimeService } from '../realtime/realtime.service.ts';
import {
  Conversation,
  ConversationMember,
  ConversationMemberRole,
  ConversationSummaryItem,
  CreateDirectConversationDTO,
  CreateGroupConversationDTO,
  UpdateGroupConversationDTO,
  AddGroupMembersDTO,
  UpdateMemberRoleDTO,
  TransferGroupOwnershipDTO,
  LeaveGroupDTO,
} from '../../../../../packages/shared-types/src/index.ts';

export class ConversationsService {
  constructor(
    private store: AuthStore = AuthStore.getInstance(),
    private realtime: RealtimeService = RealtimeService.getInstance()
  ) {}

  /**
   * Gets or atomically creates a 1-to-1 direct conversation with unique pair constraint
   */
  public getOrCreateDirectConversation(
    callerId: string,
    targetUserId: string
  ): { success: boolean; conversation?: Conversation; error?: string; statusCode?: number; isNew?: boolean } {
    return this.store.getOrCreateDirectConversation(callerId, targetUserId);
  }

  /**
   * Retrieves summary list of all conversations for caller
   */
  public getUserConversations(callerId: string): ConversationSummaryItem[] {
    return this.store.getUserConversations(callerId);
  }

  /**
   * Retrieves specific conversation details verifying membership
   */
  public getConversationById(
    conversationId: string,
    callerId: string
  ): { success: boolean; conversation?: Conversation; error?: string; statusCode?: number } {
    return this.store.getConversationById(conversationId, callerId);
  }

  /**
   * Checks whether a user is an authorized participant
   */
  public isParticipant(conversationId: string, userId: string): boolean {
    return this.store.isConversationMember(conversationId, userId);
  }

  // ============================================================================
  // STEP 09: GROUP CONVERSATIONS & MEMBER MANAGEMENT
  // ============================================================================

  /**
   * Creates a group conversation and broadcasts creation to all members
   */
  public createGroupConversation(
    callerId: string,
    dto: CreateGroupConversationDTO
  ): { success: boolean; conversation?: Conversation; error?: string; statusCode?: number } {
    const result = this.store.createGroupConversation(callerId, dto);
    if (result.success && result.conversation) {
      const conv = result.conversation;
      // Notify all initial members via personal rooms
      for (const m of conv.members) {
        this.realtime.emitToUser(m.userId, 'conversation:created', {
          conversation: conv,
        });
      }
    }
    return result;
  }

  /**
   * Adds new members to an existing group and broadcasts events
   */
  public addGroupMembers(
    conversationId: string,
    callerId: string,
    dtoOrIds: AddGroupMembersDTO | string[]
  ): { success: boolean; addedMembers?: ConversationMember[]; conversation?: Conversation; error?: string; statusCode?: number } {
    const memberUserIds = Array.isArray(dtoOrIds) ? dtoOrIds : dtoOrIds?.memberUserIds || [];
    const result = this.store.addGroupMembers(conversationId, callerId, memberUserIds);
    if (result.success && result.addedMembers && result.conversation) {
      const conv = result.conversation;
      for (const member of result.addedMembers) {
        // Broadcast to existing conversation room
        this.realtime.emitToRoom(`conversation:${conversationId}`, 'group:member_added', {
          conversationId,
          member,
          addedBy: callerId,
        });
        // Notify newly added user with the conversation details
        this.realtime.emitToUser(member.userId, 'conversation:created', {
          conversation: conv,
        });
      }
    }
    return result;
  }

  /**
   * Removes a member from a group (Owner can remove anyone; Admin can remove members)
   */
  public removeGroupMember(
    conversationId: string,
    callerId: string,
    targetUserId: string
  ): { success: boolean; error?: string; statusCode?: number } {
    const result = this.store.removeGroupMember(conversationId, callerId, targetUserId);
    if (result.success) {
      const payload = {
        conversationId,
        userId: targetUserId,
        removedBy: callerId,
      };
      this.realtime.emitToRoom(`conversation:${conversationId}`, 'group:member_removed', payload);
      this.realtime.emitToUser(targetUserId, 'group:member_removed', payload);
    }
    return result;
  }

  /**
   * Allows caller to leave a group conversation
   */
  public leaveGroup(
    conversationId: string,
    callerId: string,
    dto?: LeaveGroupDTO
  ): { success: boolean; disbanded?: boolean; newOwnerId?: string; error?: string; statusCode?: number } {
    const result = this.store.leaveGroup(conversationId, callerId, dto);
    if (result.success) {
      if (result.disbanded) {
        this.realtime.emitToRoom(`conversation:${conversationId}`, 'group:disbanded', {
          conversationId,
        });
      } else {
        if (result.newOwnerId) {
          this.realtime.emitToRoom(`conversation:${conversationId}`, 'group:ownership_transferred', {
            conversationId,
            previousOwnerId: callerId,
            newOwnerId: result.newOwnerId,
          });
        }
        this.realtime.emitToRoom(`conversation:${conversationId}`, 'group:member_left', {
          conversationId,
          userId: callerId,
        });
      }
    }
    return result;
  }

  /**
   * Promotes/demotes member role (Owner only)
   */
  public updateMemberRole(
    conversationId: string,
    callerId: string,
    targetUserId: string,
    dtoOrRole: UpdateMemberRoleDTO | ConversationMemberRole.ADMIN | ConversationMemberRole.MEMBER
  ): { success: boolean; member?: ConversationMember; conversation?: Conversation; error?: string; statusCode?: number } {
    const role = typeof dtoOrRole === 'object' && 'role' in dtoOrRole ? dtoOrRole.role : dtoOrRole;
    const result = this.store.updateMemberRole(conversationId, callerId, targetUserId, role);
    if (result.success && result.member) {
      const payload = {
        conversationId,
        userId: targetUserId,
        role,
        updatedBy: callerId,
      };
      this.realtime.emitToRoom(`conversation:${conversationId}`, 'group:role_updated', payload);
      this.realtime.emitToUser(targetUserId, 'group:role_updated', payload);
    }
    return result;
  }

  /**
   * Transfers ownership of a group to another member (Owner only)
   */
  public transferGroupOwnership(
    conversationId: string,
    callerId: string,
    dtoOrUserId: TransferGroupOwnershipDTO | string
  ): { success: boolean; conversation?: Conversation; error?: string; statusCode?: number } {
    const newOwnerUserId = typeof dtoOrUserId === 'object' && 'newOwnerUserId' in dtoOrUserId ? dtoOrUserId.newOwnerUserId : dtoOrUserId;
    const result = this.store.transferGroupOwnership(conversationId, callerId, newOwnerUserId);
    if (result.success) {
      this.realtime.emitToRoom(`conversation:${conversationId}`, 'group:ownership_transferred', {
        conversationId,
        previousOwnerId: callerId,
        newOwnerId: newOwnerUserId,
      });
    }
    return result;
  }

  /**
   * Alias for transferGroupOwnership
   */
  public transferOwnership(
    conversationId: string,
    callerId: string,
    dtoOrUserId: TransferGroupOwnershipDTO | string
  ): { success: boolean; conversation?: Conversation; error?: string; statusCode?: number } {
    return this.transferGroupOwnership(conversationId, callerId, dtoOrUserId);
  }

  /**
   * Updates group information and settings
   */
  public updateGroup(
    conversationId: string,
    callerId: string,
    dto: UpdateGroupConversationDTO
  ): { success: boolean; conversation?: Conversation; error?: string; statusCode?: number } {
    const result = this.store.updateGroup(conversationId, callerId, dto);
    if (result.success && result.conversation) {
      this.realtime.emitToRoom(`conversation:${conversationId}`, 'group:updated', {
        conversationId,
        conversation: result.conversation,
        updatedBy: callerId,
      });
    }
    return result;
  }

  /**
   * Alias for updateGroup
   */
  public updateGroupConversation(
    conversationId: string,
    callerId: string,
    dto: UpdateGroupConversationDTO
  ): { success: boolean; conversation?: Conversation; error?: string; statusCode?: number } {
    return this.updateGroup(conversationId, callerId, dto);
  }

  /**
   * Retrieves active group members with full user profiles
   */
  public getGroupMembers(
    conversationId: string,
    callerId: string
  ): { success: boolean; members?: ConversationMember[]; error?: string; statusCode?: number } {
    return this.store.getGroupMembers(conversationId, callerId);
  }

  /**
   * Disbands a group conversation (Owner only)
   */
  public disbandGroup(
    conversationId: string,
    callerId: string
  ): { success: boolean; error?: string; statusCode?: number } {
    const result = this.store.disbandGroup(conversationId, callerId);
    if (result.success) {
      this.realtime.emitToRoom(`conversation:${conversationId}`, 'group:disbanded', {
        conversationId,
      });
    }
    return result;
  }
}

