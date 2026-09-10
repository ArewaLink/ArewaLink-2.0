import { Pool } from 'pg';
import { getDatabasePool } from '../database/database.provider.ts';
import { Channel, ChannelEventType, ChannelMembership, ChannelPost, ChannelPostStatus, ChannelPostType, ChannelRole, ChannelStatus, ChannelVisibility, CreateChannelRequest, CreateCreatorRequest, CreatorChannelEvent, CreatorProfile, CreatorStatus, DiscoveryMetadata, GrowthConfiguration, ModerationConfiguration } from '../../../../../packages/shared-types/src/creator.ts';

export interface CreatorRepository {
  createCreator(request: CreateCreatorRequest): Promise<CreatorProfile>;
  getCreator(userId: string): Promise<CreatorProfile | undefined>;
  transitionCreator(userId: string, status: CreatorStatus): Promise<CreatorProfile>;
  createChannel(request: CreateChannelRequest): Promise<Channel>;
  getChannel(channelId: string, viewerId?: string): Promise<Channel | undefined>;
  discoverChannels(filters?: { category?: string; region?: string; language?: string }): Promise<Channel[]>;
  transitionChannel(ownerUserId: string, channelId: string, status: ChannelStatus, idempotencyKey: string): Promise<{ channel: Channel; event: CreatorChannelEvent }>;
  getMembership(channelId: string, userId: string): Promise<ChannelMembership | undefined>;
  changeMembership(request: { actorUserId: string; channelId: string; userId: string; status: 'active' | 'pending' | 'muted' | 'banned' | 'left'; idempotencyKey: string; role?: ChannelRole }): Promise<{ membership: ChannelMembership; event: CreatorChannelEvent }>;
  changeRole(ownerUserId: string, channelId: string, userId: string, role: ChannelRole, idempotencyKey: string): Promise<{ membership: ChannelMembership; event: CreatorChannelEvent }>;
  createPost(request: { actorUserId: string; channelId: string; contentType: ChannelPostType; textContent?: string; mediaUrl?: string }): Promise<ChannelPost>;
  transitionPost(actorUserId: string, postId: string, status: ChannelPostStatus): Promise<ChannelPost>;
  listEvents(channelId: string): Promise<CreatorChannelEvent[]>;
}

const parseBigInt = (v: any) => typeof v === 'bigint' ? v : BigInt(v);
const json = (v: any) => v ?? {};
const parseCreator = (r: any): CreatorProfile => ({ id: r.id, userId: r.user_id, displayName: r.display_name, handle: r.handle, bio: r.bio ?? undefined, avatarUrl: r.avatar_url ?? undefined, coverUrl: r.cover_url ?? undefined, category: r.category ?? undefined, status: r.status, verificationState: r.verification_state, discoveryEnabled: r.discovery_enabled, discoveryMetadata: json(r.discovery_metadata), createdAt: r.created_at, updatedAt: r.updated_at });
const parseChannel = (r: any): Channel => ({ id: r.id, ownerUserId: r.owner_user_id, creatorProfileId: r.creator_profile_id ?? undefined, name: r.name, handle: r.handle ?? undefined, description: r.description ?? undefined, avatarUrl: r.avatar_url ?? undefined, coverUrl: r.cover_url ?? undefined, category: r.category ?? undefined, status: r.status, visibility: r.visibility, discoveryEnabled: r.discovery_enabled, memberCount: r.member_count, growthConfiguration: json(r.growth_configuration), moderationConfiguration: json(r.moderation_configuration), discoveryMetadata: json(r.discovery_metadata), createdAt: r.created_at, updatedAt: r.updated_at });
const parseMembership = (r: any): ChannelMembership => ({ id: r.id, channelId: r.channel_id, userId: r.user_id, role: r.role, status: r.status, joinedAt: r.joined_at, updatedAt: r.updated_at });
const parsePost = (r: any): ChannelPost => ({ id: r.id, channelId: r.channel_id, authorUserId: r.author_user_id, contentType: r.content_type, textContent: r.text_content ?? undefined, mediaUrl: r.media_url ?? undefined, status: r.status, createdAt: r.created_at, updatedAt: r.updated_at });
const parseEvent = (r: any): CreatorChannelEvent => ({ id: r.id, channelId: r.channel_id ?? undefined, creatorProfileId: r.creator_profile_id ?? undefined, eventType: r.event_type, actorUserId: r.actor_user_id ?? undefined, targetUserId: r.target_user_id ?? undefined, previousState: r.previous_state ?? undefined, newState: r.new_state ?? undefined, idempotencyKey: r.idempotency_key, metadata: json(r.metadata), occurredAt: r.occurred_at });

export class PostgresCreatorRepository implements CreatorRepository {
  constructor(private pool: Pool = getDatabasePool()) {}

  async createCreator(request: CreateCreatorRequest): Promise<CreatorProfile> {
    const result = await this.pool.query(`INSERT INTO creator_profiles (user_id, display_name, handle, bio, category, discovery_enabled, discovery_metadata) VALUES ($1::uuid,$2::text,$3::text,$4::text,$5::text,$6::boolean,$7::jsonb) RETURNING *`, [request.userId, request.displayName, request.handle, request.bio ?? null, request.category ?? null, request.discoveryEnabled ?? true, JSON.stringify(request.discoveryMetadata ?? {})]);
    return parseCreator(result.rows[0]);
  }

  async getCreator(userId: string): Promise<CreatorProfile | undefined> {
    const result = await this.pool.query('SELECT * FROM creator_profiles WHERE user_id = $1::uuid', [userId]);
    return result.rows[0] ? parseCreator(result.rows[0]) : undefined;
  }

  async transitionCreator(userId: string, status: CreatorStatus): Promise<CreatorProfile> {
    const result = await this.pool.query('UPDATE creator_profiles SET status = $1::creator_profile_status, updated_at = CURRENT_TIMESTAMP WHERE user_id = $2::uuid RETURNING *', [status, userId]);
    if (!result.rows[0]) throw new Error('CREATOR_NOT_FOUND');
    return parseCreator(result.rows[0]);
  }

  async createChannel(request: CreateChannelRequest): Promise<Channel> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await client.query(`INSERT INTO channels (owner_user_id, creator_profile_id, name, handle, description, category, visibility, discovery_enabled, growth_configuration, moderation_configuration, discovery_metadata) VALUES ($1::uuid,$2::uuid,$3::text,$4::text,$5::text,$6::text,$7::creator_channel_visibility,$8::boolean,$9::jsonb,$10::jsonb,$11::jsonb) RETURNING *`, [request.ownerUserId, request.creatorProfileId ?? null, request.name, request.handle ?? null, request.description ?? null, request.category ?? null, request.visibility ?? 'public', request.discoveryEnabled ?? true, JSON.stringify({ allowNewMembers: true, requireApproval: false, allowMemberPosts: true, allowMemberInvites: false, ...request.growthConfiguration }), JSON.stringify({ requirePostApproval: false, allowComments: true, allowMediaPosts: true, ...request.moderationConfiguration }), JSON.stringify(request.discoveryMetadata ?? {})]);
      const channel = parseChannel(result.rows[0]);
      const membership = await client.query(`INSERT INTO channel_memberships (channel_id,user_id,role,status) VALUES ($1::uuid,$2::uuid,'owner','active') RETURNING *`, [channel.id, request.ownerUserId]);
      await client.query('UPDATE channels SET member_count = 1 WHERE id = $1::uuid', [channel.id]);
      await client.query(`INSERT INTO creator_channel_events (channel_id,event_type,actor_user_id,new_state,idempotency_key) VALUES ($1::uuid,'channel_created',$2::uuid,'draft',$3::text)`, [channel.id, request.ownerUserId, `create-${channel.id}`]);
      await client.query(`INSERT INTO creator_channel_events (channel_id,event_type,actor_user_id,target_user_id,new_state,idempotency_key) VALUES ($1::uuid,'member_joined',$2::uuid,$2::uuid,'active',$3::text)`, [channel.id, request.ownerUserId, `owner-${channel.id}`]);
      await client.query('COMMIT');
      return { ...channel, memberCount: 1 };
    } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
  }

  async getChannel(channelId: string, viewerId?: string): Promise<Channel | undefined> {
    const result = await this.pool.query(`SELECT c.* FROM channels c WHERE c.id = $1::uuid AND (c.visibility = 'public' OR c.owner_user_id = $2::uuid OR EXISTS (SELECT 1 FROM channel_memberships m WHERE m.channel_id = c.id AND m.user_id = $2::uuid AND m.status IN ('active','muted')))`, [channelId, viewerId ?? null]);
    return result.rows[0] ? parseChannel(result.rows[0]) : undefined;
  }

  async discoverChannels(filters: { category?: string; region?: string; language?: string } = {}): Promise<Channel[]> {
    const result = await this.pool.query(`SELECT * FROM channels WHERE status = 'active' AND visibility = 'public' AND discovery_enabled = true AND ($1::text IS NULL OR category = $1::text) AND ($2::text IS NULL OR discovery_metadata->'region' ? $2::text) AND ($3::text IS NULL OR discovery_metadata->'language' ? $3::text) ORDER BY created_at DESC`, [filters.category ?? null, filters.region ?? null, filters.language ?? null]);
    return result.rows.map(parseChannel);
  }

  async transitionChannel(ownerUserId: string, channelId: string, status: ChannelStatus, idempotencyKey: string): Promise<{ channel: Channel; event: CreatorChannelEvent }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const oldEvent = await client.query('SELECT * FROM creator_channel_events WHERE channel_id=$1::uuid AND idempotency_key=$2::text FOR UPDATE', [channelId, idempotencyKey]);
      if (oldEvent.rows[0]) { const row = await client.query('SELECT * FROM channels WHERE id=$1::uuid AND owner_user_id=$2::uuid', [channelId, ownerUserId]); await client.query('COMMIT'); if (!row.rows[0]) throw new Error('CHANNEL_NOT_FOUND'); return { channel: parseChannel(row.rows[0]), event: parseEvent(oldEvent.rows[0]) }; }
      const current = await client.query('SELECT * FROM channels WHERE id=$1::uuid AND owner_user_id=$2::uuid FOR UPDATE', [channelId, ownerUserId]);
      if (!current.rows[0]) throw new Error('CHANNEL_NOT_FOUND');
      const updated = await client.query('UPDATE channels SET status=$1::creator_channel_status, updated_at=CURRENT_TIMESTAMP WHERE id=$2::uuid RETURNING *', [status, channelId]);
      const eventType: ChannelEventType = status === 'active' ? 'channel_activated' : status === 'paused' ? 'channel_paused' : status === 'archived' ? 'channel_archived' : 'channel_created';
      const event = await client.query(`INSERT INTO creator_channel_events (channel_id,event_type,actor_user_id,previous_state,new_state,idempotency_key) VALUES ($1::uuid,$2::creator_channel_event_type,$3::uuid,$4::text,$5::text,$6::text) RETURNING *`, [channelId, eventType, ownerUserId, current.rows[0].status, status, idempotencyKey]);
      await client.query('COMMIT'); return { channel: parseChannel(updated.rows[0]), event: parseEvent(event.rows[0]) };
    } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
  }

  async getMembership(channelId: string, userId: string): Promise<ChannelMembership | undefined> { const r = await this.pool.query('SELECT * FROM channel_memberships WHERE channel_id=$1::uuid AND user_id=$2::uuid', [channelId, userId]); return r.rows[0] ? parseMembership(r.rows[0]) : undefined; }

  async changeMembership(request: { actorUserId: string; channelId: string; userId: string; status: 'active'|'pending'|'muted'|'banned'|'left'; idempotencyKey: string; role?: ChannelRole }): Promise<{ membership: ChannelMembership; event: CreatorChannelEvent }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const existingEvent = await client.query('SELECT * FROM creator_channel_events WHERE channel_id=$1::uuid AND idempotency_key=$2::text FOR UPDATE', [request.channelId, request.idempotencyKey]);
      if (existingEvent.rows[0]) { const m = await client.query('SELECT * FROM channel_memberships WHERE channel_id=$1::uuid AND user_id=$2::uuid', [request.channelId, request.userId]); await client.query('COMMIT'); return { membership: parseMembership(m.rows[0]), event: parseEvent(existingEvent.rows[0]) }; }
      const channel = await client.query('SELECT * FROM channels WHERE id=$1::uuid FOR UPDATE', [request.channelId]); if (!channel.rows[0]) throw new Error('CHANNEL_NOT_FOUND');
      const actor = await client.query('SELECT * FROM channel_memberships WHERE channel_id=$1::uuid AND user_id=$2::uuid FOR UPDATE', [request.channelId, request.actorUserId]);
      const target = await client.query('SELECT * FROM channel_memberships WHERE channel_id=$1::uuid AND user_id=$2::uuid FOR UPDATE', [request.channelId, request.userId]);
      const canModerate = request.actorUserId === channel.rows[0].owner_user_id || ['owner','admin','moderator'].includes(actor.rows[0]?.role);
      if (request.status === 'banned' && !canModerate) throw new Error('CHANNEL_MODERATION_DENIED');
      const previous = target.rows[0]?.status ?? 'none';
      let membership;
      if (target.rows[0]) membership = await client.query('UPDATE channel_memberships SET status=$1::creator_channel_membership_status, role=COALESCE($2::creator_channel_role,role), updated_at=CURRENT_TIMESTAMP WHERE id=$3::uuid RETURNING *', [request.status, request.role ?? null, target.rows[0].id]);
      else membership = await client.query('INSERT INTO channel_memberships (channel_id,user_id,status,role) VALUES ($1::uuid,$2::uuid,$3::creator_channel_membership_status,$4::creator_channel_role) RETURNING *', [request.channelId, request.userId, request.status, request.role ?? 'member']);
      const beforeActive = previous === 'active' || previous === 'muted'; const afterActive = request.status === 'active' || request.status === 'muted';
      if (beforeActive !== afterActive) await client.query('UPDATE channels SET member_count=GREATEST(0,member_count + $1::integer), updated_at=CURRENT_TIMESTAMP WHERE id=$2::uuid', [afterActive ? 1 : -1, request.channelId]);
      const eventType: ChannelEventType = request.status === 'banned' ? 'member_banned' : request.status === 'left' ? 'member_left' : 'member_joined';
      const event = await client.query(`INSERT INTO creator_channel_events (channel_id,event_type,actor_user_id,target_user_id,previous_state,new_state,idempotency_key) VALUES ($1::uuid,$2::creator_channel_event_type,$3::uuid,$4::uuid,$5::text,$6::text,$7::text) RETURNING *`, [request.channelId,eventType,request.actorUserId,request.userId,previous,request.status,request.idempotencyKey]);
      await client.query('COMMIT'); return { membership: parseMembership(membership.rows[0]), event: parseEvent(event.rows[0]) };
    } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
  }

  async changeRole(ownerUserId: string, channelId: string, userId: string, role: ChannelRole, idempotencyKey: string): Promise<{ membership: ChannelMembership; event: CreatorChannelEvent }> {
    const client = await this.pool.connect();
    try { await client.query('BEGIN'); const existing = await client.query('SELECT * FROM creator_channel_events WHERE channel_id=$1::uuid AND idempotency_key=$2::text FOR UPDATE',[channelId,idempotencyKey]); const current = await client.query('SELECT c.owner_user_id,m.* FROM channels c JOIN channel_memberships m ON m.channel_id=c.id WHERE c.id=$1::uuid AND m.user_id=$2::uuid FOR UPDATE',[channelId,userId]); if (!current.rows[0] || current.rows[0].owner_user_id !== ownerUserId) throw new Error('CHANNEL_ROLE_DENIED'); if (existing.rows[0]) { await client.query('COMMIT'); return { membership: parseMembership(current.rows[0]), event: parseEvent(existing.rows[0]) }; } const updated = await client.query('UPDATE channel_memberships SET role=$1::creator_channel_role,updated_at=CURRENT_TIMESTAMP WHERE channel_id=$2::uuid AND user_id=$3::uuid RETURNING *',[role,channelId,userId]); const event = await client.query(`INSERT INTO creator_channel_events (channel_id,event_type,actor_user_id,target_user_id,previous_state,new_state,idempotency_key) VALUES ($1::uuid,'member_role_changed',$2::uuid,$3::uuid,$4::text,$5::text,$6::text) RETURNING *`,[channelId,ownerUserId,userId,current.rows[0].role,role,idempotencyKey]); await client.query('COMMIT'); return { membership: parseMembership(updated.rows[0]), event: parseEvent(event.rows[0]) }; } catch(e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
  }

  async createPost(request: { actorUserId: string; channelId: string; contentType: ChannelPostType; textContent?: string; mediaUrl?: string }): Promise<ChannelPost> { const result = await this.pool.query(`INSERT INTO channel_posts (channel_id,author_user_id,content_type,text_content,media_url,status) SELECT $1::uuid,$2::uuid,$3::creator_channel_post_type,$4::text,$5::text,CASE WHEN (c.moderation_configuration->>'requirePostApproval')::boolean THEN 'draft'::creator_channel_post_status ELSE 'published'::creator_channel_post_status END FROM channels c JOIN channel_memberships m ON m.channel_id=c.id AND m.user_id=$2::uuid AND m.status IN ('active','muted') WHERE c.id=$1::uuid AND (m.role IN ('owner','admin','moderator') OR (c.growth_configuration->>'allowMemberPosts')::boolean) RETURNING *`, [request.channelId,request.actorUserId,request.contentType,request.textContent ?? null,request.mediaUrl ?? null]); if (!result.rows[0]) throw new Error('POST_NOT_AUTHORIZED'); return parsePost(result.rows[0]); }

  async transitionPost(actorUserId: string, postId: string, status: ChannelPostStatus): Promise<ChannelPost> { const r = await this.pool.query(`UPDATE channel_posts p SET status=$1::creator_channel_post_status,updated_at=CURRENT_TIMESTAMP FROM channels c JOIN channel_memberships m ON m.channel_id=c.id WHERE p.id=$2::uuid AND p.channel_id=c.id AND m.user_id=$3::uuid AND m.status IN ('active','muted') AND (m.role IN ('owner','admin','moderator') OR $1::creator_channel_post_status IN ('published','hidden')) RETURNING p.*`,[status,postId,actorUserId]); if (!r.rows[0]) throw new Error('POST_NOT_AUTHORIZED'); return parsePost(r.rows[0]); }

  async listEvents(channelId: string): Promise<CreatorChannelEvent[]> { const r=await this.pool.query('SELECT * FROM creator_channel_events WHERE channel_id=$1::uuid ORDER BY occurred_at ASC,id ASC',[channelId]); return r.rows.map(parseEvent); }
}
