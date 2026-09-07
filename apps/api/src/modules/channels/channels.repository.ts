import { AuthStore } from '../auth/auth.store.ts';
import {
  BroadcastChannel,
  ChannelListQuery,
  ChannelPublication,
  ChannelPublicationQuery,
  ChannelSubscription,
  CreateChannelDTO,
  PublishChannelDTO,
  UpdateChannelDTO,
} from '../../../../../packages/shared-types/src/index.ts';

export interface ChannelRepository {
  create(ownerId: string, dto: CreateChannelDTO): Promise<any>;
  get(channelId: string, viewerId?: string): Promise<any>;
  list(viewerId: string, query?: ChannelListQuery): Promise<any>;
  update(channelId: string, ownerId: string, dto: UpdateChannelDTO): Promise<any>;
  subscribe(channelId: string, accountId: string): Promise<any>;
  unsubscribe(channelId: string, accountId: string): Promise<any>;
  getSubscription(channelId: string, accountId: string): Promise<ChannelSubscription | undefined>;
  publish(channelId: string, publisherId: string, dto: PublishChannelDTO): Promise<any>;
  listPublications(channelId: string, viewerId: string, query?: ChannelPublicationQuery): Promise<any>;
  markRead(channelId: string, accountId: string, publicationId?: string): Promise<any>;
}

export class InMemoryChannelRepository implements ChannelRepository {
  constructor(private store: AuthStore = AuthStore.getInstance()) {}
  async create(ownerId: string, dto: CreateChannelDTO) { return this.store.createBroadcastChannel(ownerId, dto); }
  async get(channelId: string, viewerId?: string) { return this.store.getBroadcastChannel(channelId, viewerId); }
  async list(viewerId: string, query?: ChannelListQuery) { return this.store.listBroadcastChannels(viewerId, query); }
  async update(channelId: string, ownerId: string, dto: UpdateChannelDTO) { return this.store.updateBroadcastChannel(channelId, ownerId, dto); }
  async subscribe(channelId: string, accountId: string) { return this.store.subscribeToBroadcastChannel(channelId, accountId); }
  async unsubscribe(channelId: string, accountId: string) { return this.store.unsubscribeFromBroadcastChannel(channelId, accountId); }
  async getSubscription(channelId: string, accountId: string) { return this.store.getChannelSubscription(channelId, accountId); }
  async publish(channelId: string, publisherId: string, dto: PublishChannelDTO) { return this.store.publishToBroadcastChannel(channelId, publisherId, dto); }
  async listPublications(channelId: string, viewerId: string, query?: ChannelPublicationQuery) { return this.store.listChannelPublications(channelId, viewerId, query); }
  async markRead(channelId: string, accountId: string, publicationId?: string) { return this.store.markChannelRead(channelId, accountId, publicationId); }
}
