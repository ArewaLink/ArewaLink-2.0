import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { closeDatabasePool, getDatabasePool } from '../../apps/api/src/modules/database/database.provider.ts';
import { CreatorService } from '../../apps/api/src/modules/creator/creator.service.ts';
import { PostgresCreatorRepository } from '../../apps/api/src/modules/creator/creator.repository.ts';

export async function testCreatorFoundation(): Promise<{ name: string; passed: boolean; error?: string }> {
  const pool = getDatabasePool();
  const ownerId = randomUUID() as `${string}-${string}-${string}-${string}-${string}`;
  const memberId = randomUUID() as `${string}-${string}-${string}-${string}-${string}`;
  const outsiderId = randomUUID() as `${string}-${string}-${string}-${string}-${string}`;
  const store = { findAccountById: (id: `${string}-${string}-${string}-${string}-${string}`) => [ownerId, memberId, outsiderId].includes(id) ? { id } : undefined } as any;
  const repository = new PostgresCreatorRepository(pool);
  const service = new CreatorService(store, repository);
  let creatorId = '';
  let channelId = '';
  let postId = '';

  try {
    for (const [id, suffix] of [[ownerId, 'owner'], [memberId, 'member'], [outsiderId, 'outsider']] as const) {
      await pool.query(`INSERT INTO accounts (id, phone_number, email, handle, password_hash, password_salt, status, role, is_verified, created_at, updated_at) VALUES ($1::uuid,$2::text,$3::text,$4::text,'hash','salt','active','user',true,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`, [id, `+234${id.replace(/-/g, '').slice(0, 9)}`, `creator.${suffix}.${id.slice(0, 8)}@arewalink.ng`, `creator_${suffix}_${id.slice(0, 8)}`]);
    }
    const creator = await service.createCreator({ userId: ownerId, displayName: 'Creator One', handle: `creator_${ownerId.replace(/-/g, '').slice(0, 12)}`, category: 'community', discoveryMetadata: { language: ['en'], region: ['NG'] } });
    creatorId = creator.id;
    if (creator.status !== 'active' || creator.discoveryMetadata.region?.[0] !== 'NG') throw new Error('Creator creation failed');
    try { await service.createCreator({ userId: memberId, displayName: 'Duplicate', handle: creator.handle }); throw new Error('Duplicate creator handle should fail'); } catch (error) { if ((error as Error).message !== '23505' && !(error instanceof Error && /duplicate|unique/i.test(error.message))) throw error; }
    const paused = await service.transitionCreator(ownerId, 'paused'); if (paused.status !== 'paused') throw new Error('Creator pause failed');
    try { await service.transitionCreator(ownerId, 'archived'); } catch { throw new Error('Creator paused to archived should be legal'); }

    const channel = await service.createChannel({ ownerUserId: ownerId, creatorProfileId: creator.id, name: 'Arewa Creators', handle: `arewa_${ownerId.replace(/-/g, '').slice(0, 10)}`, visibility: 'public', category: 'community', discoveryEnabled: true, growthConfiguration: { allowMemberPosts: true, requireApproval: false }, discoveryMetadata: { region: ['NG'], language: ['en'] } });
    channelId = channel.id;
    if (channel.memberCount !== 1 || channel.status !== 'draft') throw new Error('Channel creation/count failed');
    const active = await service.transitionChannel(ownerId, channel.id, 'active', 'channel-active-1'); if (active.channel.status !== 'active') throw new Error('Channel activation failed');
    const discovered = await service.discoverChannels({ region: 'NG' }); if (!discovered.some((item) => item.id === channel.id)) throw new Error('Channel discovery failed');

    const joined = await service.joinChannel(memberId, channel.id, 'join-member-1');
    if (joined.membership.status !== 'active') throw new Error('Membership creation failed');
    const repeatedJoin = await service.joinChannel(memberId, channel.id, 'join-member-1'); if (repeatedJoin.event.id !== joined.event.id) throw new Error('Membership idempotency failed');
    const afterJoin = await repository.getChannel(channel.id, memberId); if (!afterJoin || afterJoin.memberCount !== 2) throw new Error('Member count increment failed');
    try { await service.getChannel(channel.id, outsiderId); } catch (error) { if ((error as Error).message !== 'CHANNEL_NOT_FOUND') throw error; }

    const role = await service.changeRole(ownerId, channel.id, memberId, 'moderator', 'role-member-1'); if (role.membership.role !== 'moderator') throw new Error('Role change failed');
    const roleRepeat = await service.changeRole(ownerId, channel.id, memberId, 'moderator', 'role-member-1'); if (roleRepeat.event.id !== role.event.id) throw new Error('Role idempotency failed');
    try { await service.changeRole(memberId, channel.id, ownerId, 'admin', 'role-denied-1'); throw new Error('Non-owner role change should fail'); } catch (error) { if ((error as Error).message !== 'CHANNEL_ROLE_DENIED') throw error; }

    const post = await service.createPost({ actorUserId: memberId, channelId: channel.id, contentType: 'text', textContent: 'Welcome to the channel' }); postId = post.id; if (post.status !== 'published') throw new Error('Post authorization failed');
    await service.banMember(ownerId, channel.id, memberId, 'ban-member-1');
    const afterBan = await repository.getChannel(channel.id, ownerId); if (!afterBan || afterBan.memberCount !== 1) throw new Error('Member count decrement failed');
    try { await service.createPost({ actorUserId: memberId, channelId: channel.id, contentType: 'text', textContent: 'Should be blocked' }); throw new Error('Banned member post should fail'); } catch (error) { if ((error as Error).message !== 'POST_NOT_AUTHORIZED') throw error; }
    try { await service.transitionChannel(ownerId, channel.id, 'draft', 'illegal-channel-1'); throw new Error('Invalid channel transition should fail'); } catch (error) { if ((error as Error).message !== 'INVALID_CHANNEL_TRANSITION') throw error; }
    const events = await service.listEvents(channel.id); if (events.length < 6) throw new Error('Audit events missing');
    const persisted = await pool.query('SELECT COUNT(*)::int AS count FROM channel_memberships WHERE channel_id=$1::uuid', [channel.id]); if (persisted.rows[0].count !== 2) throw new Error('Membership persistence failed');

    return { name: 'Step 44 Creator Tools & Channel / Community Growth', passed: true };
  } catch (error) {
    return { name: 'Step 44 Creator Tools & Channel / Community Growth', passed: false, error: error instanceof Error ? error.message : String(error) };
  } finally {
    try {
      if (postId) await pool.query('DELETE FROM channel_posts WHERE id=$1::uuid', [postId]);
      if (channelId) await pool.query('DELETE FROM creator_channel_events WHERE channel_id=$1::uuid', [channelId]);
      if (channelId) await pool.query('DELETE FROM channel_memberships WHERE channel_id=$1::uuid', [channelId]);
      if (channelId) await pool.query('DELETE FROM channels WHERE id=$1::uuid', [channelId]);
      if (creatorId) await pool.query('DELETE FROM creator_profiles WHERE id=$1::uuid', [creatorId]);
      await pool.query('DELETE FROM accounts WHERE id IN ($1::uuid,$2::uuid,$3::uuid)', [ownerId, memberId, outsiderId]);
    } finally { await closeDatabasePool(); }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await testCreatorFoundation();
  console.log(result.passed ? `PASS: ${result.name}` : `FAIL: ${result.name}: ${result.error ?? 'Unknown error'}`);
  if (!result.passed) process.exit(1);
}
