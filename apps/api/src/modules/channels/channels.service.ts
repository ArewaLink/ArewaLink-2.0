import { RealtimeService } from '../realtime/realtime.service.ts';
import {
  ChannelListQuery,
  ChannelPublicationQuery,
  CreateChannelDTO,
  PublishChannelDTO,
  UpdateChannelDTO,
} from '../../../../../packages/shared-types/src/index.ts';
import { ChannelRepository, InMemoryChannelRepository } from './channels.repository.ts';

export class ChannelsService {
  constructor(
    private repository: ChannelRepository = new InMemoryChannelRepository(),
    private realtime: RealtimeService = RealtimeService.getInstance()
  ) {}

  async create(ownerId: string, dto: CreateChannelDTO) {
    const result = await this.repository.create(ownerId, dto);
    if (result.success) this.realtime.emit('channel:created', { channel: result.channel });
    return result;
  }

  async get(channelId: string, viewerId: string) { return this.repository.get(channelId, viewerId); }
  async list(viewerId: string, query?: ChannelListQuery) { return this.repository.list(viewerId, query); }

  async update(channelId: string, ownerId: string, dto: UpdateChannelDTO) {
    const result = await this.repository.update(channelId, ownerId, dto);
    if (result.success) this.realtime.emit('channel:updated', { channel: result.channel });
    return result;
  }

  async subscribe(channelId: string, accountId: string, socketId?: string) {
    const result = await this.repository.subscribe(channelId, accountId);
    if (result.success) {
      if (socketId) this.realtime.subscribeToChannelRoom(socketId, channelId);
      this.realtime.emit('channel:subscribed', { channelId, subscription: result.subscription });
    }
    return result;
  }

  async unsubscribe(channelId: string, accountId: string, socketId?: string) {
    const result = await this.repository.unsubscribe(channelId, accountId);
    if (result.success) {
      if (socketId) this.realtime.unsubscribeFromChannelRoom(socketId, channelId);
      this.realtime.emit('channel:unsubscribed', { channelId, accountId });
    }
    return result;
  }

  async publish(channelId: string, publisherId: string, dto: PublishChannelDTO) {
    const result = await this.repository.publish(channelId, publisherId, dto);
    if (result.success && result.publication) {
      await this.realtime.broadcastChannelPublication(channelId, result.publication, async (accountId) => (await this.repository.getSubscription(channelId, accountId))?.state === 'active');
    }
    return result;
  }

  async listPublications(channelId: string, viewerId: string, query?: ChannelPublicationQuery) {
    return this.repository.listPublications(channelId, viewerId, query);
  }

  async markRead(channelId: string, accountId: string, publicationId?: string) {
    return this.repository.markRead(channelId, accountId, publicationId);
  }
}
