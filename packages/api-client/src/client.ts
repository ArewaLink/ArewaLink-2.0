import { ApiClientConfig, SendMessageDto, CreateConversationDto } from './types.ts';
import {
  ApiResponseEnvelope,
  UserProfile,
  Conversation,
  Message,
  RegisterDto,
  LoginDto,
  RefreshTokenDto,
  LogoutDto,
  UpdateProfileDto,
  AuthResponse,
  AuthTokens,
  DeviceSession,
  Attachment,
  InitUploadDTO,
  InitUploadResponse,
  CompleteUploadDTO,
  MediaCategory,
  CreateGroupConversationDTO,
  UpdateGroupConversationDTO,
  AddGroupMembersDTO,
  UpdateMemberRoleDTO,
  TransferGroupOwnershipDTO,
  LeaveGroupDTO,
  ConversationMember,
} from '../../shared-types/src/index.ts';

export class ArewaLinkApiClient {
  private baseUrl: string;
  private getAuthToken?: () => Promise<string | null> | string | null;
  private onUnauthorized?: () => void;

  constructor(config: ApiClientConfig) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, '');
    this.getAuthToken = config.getAuthToken;
    this.onUnauthorized = config.onUnauthorized;
  }

  private async request<T>(path: string, options: RequestInit = {}): Promise<ApiResponseEnvelope<T>> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...((options.headers as Record<string, string>) || {}),
    };

    if (this.getAuthToken) {
      const token = await this.getAuthToken();
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
    }

    const response = await fetch(`${this.baseUrl}${path}`, {
      ...options,
      headers,
    });

    if (response.status === 401 && this.onUnauthorized) {
      this.onUnauthorized();
    }

    const data: ApiResponseEnvelope<T> = await response.json();
    if (!response.ok || !data.success) {
      throw new Error(data?.meta ? `API Error (${data.statusCode})` : 'Network request failed');
    }

    return data;
  }

  // System Health
  async getHealth(): Promise<ApiResponseEnvelope<{ status: string; uptime: number }>> {
    return this.request<{ status: string; uptime: number }>('/api/v1/health');
  }

  // Auth Endpoints
  async register(dto: RegisterDto): Promise<ApiResponseEnvelope<AuthResponse>> {
    return this.request<AuthResponse>('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify(dto),
    });
  }

  async login(dto: LoginDto): Promise<ApiResponseEnvelope<AuthResponse>> {
    return this.request<AuthResponse>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify(dto),
    });
  }

  async refreshTokens(dto: RefreshTokenDto): Promise<ApiResponseEnvelope<{ tokens: AuthTokens; session: DeviceSession }>> {
    return this.request<{ tokens: AuthTokens; session: DeviceSession }>('/api/v1/auth/refresh', {
      method: 'POST',
      body: JSON.stringify(dto),
    });
  }

  async logout(dto?: LogoutDto): Promise<ApiResponseEnvelope<{ message: string }>> {
    return this.request<{ message: string }>('/api/v1/auth/logout', {
      method: 'POST',
      body: JSON.stringify(dto || {}),
    });
  }

  async getActiveSessions(): Promise<ApiResponseEnvelope<DeviceSession[]>> {
    return this.request<DeviceSession[]>('/api/v1/auth/sessions');
  }

  async revokeSession(sessionId: string): Promise<ApiResponseEnvelope<{ success: boolean }>> {
    return this.request<{ success: boolean }>(`/api/v1/auth/sessions/${sessionId}`, {
      method: 'DELETE',
    });
  }

  // User Profile
  async getCurrentUser(): Promise<ApiResponseEnvelope<UserProfile>> {
    return this.request<UserProfile>('/api/v1/users/me');
  }

  async updateProfile(dto: UpdateProfileDto): Promise<ApiResponseEnvelope<UserProfile>> {
    return this.request<UserProfile>('/api/v1/users/me', {
      method: 'PATCH',
      body: JSON.stringify(dto),
    });
  }

  // Conversations
  async getConversations(): Promise<ApiResponseEnvelope<Conversation[]>> {
    return this.request<Conversation[]>('/api/v1/conversations');
  }

  async createConversation(dto: CreateConversationDto): Promise<ApiResponseEnvelope<Conversation>> {
    return this.request<Conversation>('/api/v1/conversations', {
      method: 'POST',
      body: JSON.stringify(dto),
    });
  }

  // Messages
  async getMessages(conversationId: string): Promise<ApiResponseEnvelope<Message[]>> {
    return this.request<Message[]>(`/api/v1/conversations/${conversationId}/messages`);
  }

  async sendMessage(dto: SendMessageDto): Promise<ApiResponseEnvelope<Message>> {
    return this.request<Message>(`/api/v1/conversations/${dto.conversationId}/messages`, {
      method: 'POST',
      body: JSON.stringify(dto),
    });
  }

  // Media & Attachments Pipeline
  async initMediaUpload(dto: InitUploadDTO): Promise<ApiResponseEnvelope<InitUploadResponse>> {
    return this.request<InitUploadResponse>('/api/v1/media/upload/init', {
      method: 'POST',
      body: JSON.stringify(dto),
    });
  }

  async uploadMediaData(uploadUrl: string, file: Blob | File): Promise<ApiResponseEnvelope<Attachment>> {
    const headers: Record<string, string> = {};
    if (this.getAuthToken) {
      const token = await this.getAuthToken();
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
    }
    const fullUrl = uploadUrl.startsWith('http') ? uploadUrl : `${this.baseUrl}${uploadUrl}`;
    const response = await fetch(fullUrl, {
      method: 'POST',
      headers,
      body: file,
    });
    return response.json();
  }

  async completeMediaUpload(attachmentId: string, dto: CompleteUploadDTO): Promise<ApiResponseEnvelope<Attachment>> {
    return this.request<Attachment>(`/api/v1/media/upload/${attachmentId}/complete`, {
      method: 'POST',
      body: JSON.stringify(dto),
    });
  }

  async getAttachment(attachmentId: string): Promise<ApiResponseEnvelope<Attachment>> {
    return this.request<Attachment>(`/api/v1/media/${attachmentId}`);
  }

  async deleteAttachment(attachmentId: string): Promise<ApiResponseEnvelope<{ deleted: boolean }>> {
    return this.request<{ deleted: boolean }>(`/api/v1/media/${attachmentId}`, {
      method: 'DELETE',
    });
  }

  async getConversationMedia(conversationId: string, category?: MediaCategory): Promise<ApiResponseEnvelope<Attachment[]>> {
    const query = category ? `?category=${category}` : '';
    return this.request<Attachment[]>(`/api/v1/conversations/${conversationId}/media${query}`);
  }

  // ============================================================================
  // Step 09: Group Conversations, Member Management & Admin Roles
  // ============================================================================

  async createGroupConversation(dto: CreateGroupConversationDTO): Promise<ApiResponseEnvelope<Conversation>> {
    return this.request<Conversation>('/api/v1/conversations/group', {
      method: 'POST',
      body: JSON.stringify(dto),
    });
  }

  async addGroupMembers(
    conversationId: string,
    dto: AddGroupMembersDTO
  ): Promise<ApiResponseEnvelope<{ addedMembers: ConversationMember[]; conversation: Conversation }>> {
    return this.request<{ addedMembers: ConversationMember[]; conversation: Conversation }>(
      `/api/v1/conversations/${conversationId}/members`,
      {
        method: 'POST',
        body: JSON.stringify(dto),
      }
    );
  }

  async removeGroupMember(
    conversationId: string,
    targetUserId: string
  ): Promise<ApiResponseEnvelope<{ removedUserId: string }>> {
    return this.request<{ removedUserId: string }>(
      `/api/v1/conversations/${conversationId}/members/${targetUserId}`,
      {
        method: 'DELETE',
      }
    );
  }

  async leaveGroup(
    conversationId: string,
    dto?: LeaveGroupDTO
  ): Promise<ApiResponseEnvelope<{ left: boolean; disbanded?: boolean; newOwnerId?: string }>> {
    return this.request<{ left: boolean; disbanded?: boolean; newOwnerId?: string }>(
      `/api/v1/conversations/${conversationId}/leave`,
      {
        method: 'POST',
        body: dto ? JSON.stringify(dto) : undefined,
      }
    );
  }

  async updateMemberRole(
    conversationId: string,
    targetUserId: string,
    dto: UpdateMemberRoleDTO
  ): Promise<ApiResponseEnvelope<ConversationMember>> {
    return this.request<ConversationMember>(
      `/api/v1/conversations/${conversationId}/members/${targetUserId}/role`,
      {
        method: 'PATCH',
        body: JSON.stringify(dto),
      }
    );
  }

  async transferGroupOwnership(
    conversationId: string,
    dto: TransferGroupOwnershipDTO
  ): Promise<ApiResponseEnvelope<Conversation>> {
    return this.request<Conversation>(
      `/api/v1/conversations/${conversationId}/transfer-ownership`,
      {
        method: 'POST',
        body: JSON.stringify(dto),
      }
    );
  }

  async updateGroup(
    conversationId: string,
    dto: UpdateGroupConversationDTO
  ): Promise<ApiResponseEnvelope<Conversation>> {
    return this.request<Conversation>(
      `/api/v1/conversations/${conversationId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(dto),
      }
    );
  }

  async getGroupMembers(conversationId: string): Promise<ApiResponseEnvelope<ConversationMember[]>> {
    return this.request<ConversationMember[]>(`/api/v1/conversations/${conversationId}/members`);
  }

  async disbandGroup(conversationId: string): Promise<ApiResponseEnvelope<{ disbanded: boolean }>> {
    return this.request<{ disbanded: boolean }>(
      `/api/v1/conversations/${conversationId}/disband`,
      {
        method: 'POST',
      }
    );
  }
}
