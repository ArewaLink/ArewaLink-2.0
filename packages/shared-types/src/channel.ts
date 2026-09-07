export type ChannelVisibility = 'public' | 'private';
export type ChannelStatus = 'active' | 'deleted';
export type ChannelSubscriptionState = 'active' | 'unsubscribed';
export type ChannelPublicationStatus = 'published' | 'deleted';

export interface BroadcastChannel {
  id: string;
  slug: string;
  ownerId: string;
  name: string;
  description?: string;
  avatarUrl?: string;
  visibility: ChannelVisibility;
  status: ChannelStatus;
  createdAt: string;
  updatedAt: string;
  subscriberCount: number;
  isSubscribed?: boolean;
}

export interface ChannelSubscription {
  channelId: string;
  accountId: string;
  state: ChannelSubscriptionState;
  subscribedAt: string;
  updatedAt: string;
  lastReadPublicationId?: string;
}

export interface ChannelPublication {
  id: string;
  channelId: string;
  publisherId: string;
  content: string;
  attachmentIds?: string[];
  status: ChannelPublicationStatus;
  clientPublicationId?: string;
  publishedAt: string;
  updatedAt: string;
}

export interface CreateChannelDTO {
  slug: string;
  name: string;
  description?: string;
  avatarUrl?: string;
  visibility?: ChannelVisibility;
}

export interface UpdateChannelDTO {
  name?: string;
  description?: string;
  avatarUrl?: string;
  visibility?: ChannelVisibility;
}

export interface PublishChannelDTO {
  content: string;
  attachmentIds?: string[];
  clientPublicationId?: string;
}

export interface ChannelListQuery {
  query?: string;
  limit?: number;
  offset?: number;
}

export interface ChannelPublicationQuery {
  limit?: number;
  after?: string;
}

export interface ChannelPublicationEvent {
  channelId: string;
  publication: ChannelPublication;
}
