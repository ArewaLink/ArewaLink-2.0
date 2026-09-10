import { AuthGuard } from '../auth/auth.guard.ts';
import { ChannelPostStatus, ChannelPostType, ChannelRole, ChannelStatus, CreateChannelRequest, CreateCreatorRequest } from '../../../../../packages/shared-types/src/creator.ts';
import { CreatorService } from './creator.service.ts';

export class CreatorController {
  constructor(private service: CreatorService = new CreatorService()) {}
  async createCreator(header: string, request: Omit<CreateCreatorRequest,'userId'>): Promise<any> { const auth=AuthGuard.authenticate(header); if(!auth.authenticated||!auth.user)return auth.error; return this.service.createCreator({...request,userId:auth.user.userId}); }
  async createChannel(header: string, request: Omit<CreateChannelRequest,'ownerUserId'>): Promise<any> { const auth=AuthGuard.authenticate(header); if(!auth.authenticated||!auth.user)return auth.error; return this.service.createChannel({...request,ownerUserId:auth.user.userId}); }
  async getChannel(header: string, channelId: string): Promise<any> { const auth=AuthGuard.authenticate(header); if(!auth.authenticated||!auth.user)return auth.error; return this.service.getChannel(channelId,auth.user.userId); }
  async joinChannel(header: string, channelId: string, idempotencyKey: string): Promise<any> { const auth=AuthGuard.authenticate(header); if(!auth.authenticated||!auth.user)return auth.error; return this.service.joinChannel(auth.user.userId,channelId,idempotencyKey); }
  async createPost(header: string, channelId: string, contentType: ChannelPostType, textContent?: string, mediaUrl?: string): Promise<any> { const auth=AuthGuard.authenticate(header); if(!auth.authenticated||!auth.user)return auth.error; return this.service.createPost({actorUserId:auth.user.userId,channelId,contentType,textContent,mediaUrl}); }
  async transitionChannel(header: string, channelId: string, status: ChannelStatus, idempotencyKey: string): Promise<any> { const auth=AuthGuard.authenticate(header); if(!auth.authenticated||!auth.user)return auth.error; return this.service.transitionChannel(auth.user.userId,channelId,status,idempotencyKey); }
  async changeRole(header: string, channelId: string, userId: string, role: ChannelRole, idempotencyKey: string): Promise<any> { const auth=AuthGuard.authenticate(header); if(!auth.authenticated||!auth.user)return auth.error; return this.service.changeRole(auth.user.userId,channelId,userId,role,idempotencyKey); }
  async transitionPost(header: string, postId: string, status: ChannelPostStatus): Promise<any> { const auth=AuthGuard.authenticate(header); if(!auth.authenticated||!auth.user)return auth.error; return this.service.transitionPost(auth.user.userId,postId,status); }
}
