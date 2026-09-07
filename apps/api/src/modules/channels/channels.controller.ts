import {
  ApiErrorEnvelope,
  ApiResponseEnvelope,
  BroadcastChannel,
  ChannelPublication,
  ChannelSubscription,
  CreateChannelDTO,
  PublishChannelDTO,
  UpdateChannelDTO,
} from '../../../../../packages/shared-types/src/index.ts';
import { AuthGuard } from '../auth/auth.guard.ts';
import { CryptoService } from '../auth/crypto.service.ts';
import { ChannelsService } from './channels.service.ts';

export class ChannelsController {
  constructor(private service: ChannelsService = new ChannelsService()) {}

  private meta() { return { timestamp: new Date().toISOString(), requestId: `req_${CryptoService.randomBytesHex(6)}` }; }
  private error(message: string, statusCode = 400): ApiErrorEnvelope { return { success: false, statusCode, error: { code: statusCode === 403 ? 'FORBIDDEN' : 'CHANNEL_ERROR', message }, meta: this.meta() }; }

  async create(authHeader: string | undefined, body: CreateChannelDTO): Promise<ApiResponseEnvelope<BroadcastChannel> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) return auth.error!;
    const result = await this.service.create(auth.user.userId, body);
    if (!result.success || !result.channel) return this.error(result.error || 'Unable to create channel', result.statusCode);
    return { success: true, statusCode: 201, data: result.channel, meta: this.meta() };
  }

  async list(authHeader: string | undefined, query?: { query?: string; limit?: number; offset?: number }): Promise<ApiResponseEnvelope<any> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) return auth.error!;
    return { success: true, statusCode: 200, data: await this.service.list(auth.user.userId, query), meta: this.meta() };
  }

  async get(authHeader: string | undefined, channelId: string): Promise<ApiResponseEnvelope<BroadcastChannel> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) return auth.error!;
    const result = await this.service.get(channelId, auth.user.userId);
    if (!result.success || !result.channel) return this.error(result.error || 'Channel not found', result.statusCode);
    return { success: true, statusCode: 200, data: result.channel, meta: this.meta() };
  }

  async update(authHeader: string | undefined, channelId: string, body: UpdateChannelDTO): Promise<ApiResponseEnvelope<BroadcastChannel> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) return auth.error!;
    const result = await this.service.update(channelId, auth.user.userId, body);
    if (!result.success || !result.channel) return this.error(result.error || 'Unable to update channel', result.statusCode);
    return { success: true, statusCode: 200, data: result.channel, meta: this.meta() };
  }

  async subscribe(authHeader: string | undefined, channelId: string): Promise<ApiResponseEnvelope<ChannelSubscription> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) return auth.error!;
    const result = await this.service.subscribe(channelId, auth.user.userId);
    if (!result.success || !result.subscription) return this.error(result.error || 'Unable to subscribe', result.statusCode);
    return { success: true, statusCode: result.statusCode || 200, data: result.subscription, meta: this.meta() };
  }

  async unsubscribe(authHeader: string | undefined, channelId: string): Promise<ApiResponseEnvelope<{ unsubscribed: boolean }> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) return auth.error!;
    const result = await this.service.unsubscribe(channelId, auth.user.userId);
    if (!result.success) return this.error(result.error || 'Unable to unsubscribe', result.statusCode);
    return { success: true, statusCode: 200, data: { unsubscribed: true }, meta: this.meta() };
  }

  async publish(authHeader: string | undefined, channelId: string, body: PublishChannelDTO): Promise<ApiResponseEnvelope<ChannelPublication> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) return auth.error!;
    const result = await this.service.publish(channelId, auth.user.userId, body);
    if (!result.success || !result.publication) return this.error(result.error || 'Unable to publish', result.statusCode);
    return { success: true, statusCode: result.statusCode || 201, data: result.publication, meta: this.meta() };
  }

  async publications(authHeader: string | undefined, channelId: string, query?: { limit?: number; after?: string }): Promise<ApiResponseEnvelope<any> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) return auth.error!;
    const result = await this.service.listPublications(channelId, auth.user.userId, query);
    if (!result.success) return this.error(result.error || 'Unable to load publications', result.statusCode);
    return { success: true, statusCode: 200, data: result, meta: this.meta() };
  }

  async markRead(authHeader: string | undefined, channelId: string, publicationId?: string): Promise<ApiResponseEnvelope<{ read: boolean }> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) return auth.error!;
    const result = await this.service.markRead(channelId, auth.user.userId, publicationId);
    if (!result.success) return this.error(result.error || 'Unable to update read state', result.statusCode);
    return { success: true, statusCode: 200, data: { read: true }, meta: this.meta() };
  }
}
