import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (relativePath: string) => readFileSync(`${root}${relativePath}`, 'utf8');

export function testWebVoiceRoomLifecycleContract(): { name: string; passed: boolean; error?: string } {
  const name = 'Web voice-room lifecycle contract';
  try {
    const panel = read('apps/web/src/calls/WebVoiceRoomPanel.tsx');
    const browserApi = read('src/lib/browserApi.ts');
    const apiController = read('apps/api/src/http/api.controller.ts');
    const authStore = read('apps/api/src/modules/auth/auth.store.ts');
    const voiceRoomTest = read('tests/calls/voice-rooms.test.ts');

    for (const requiredCall of [
      'calls.createVoiceRoom(authHeader, { conversationId, type, title })',
      'calls.joinVoiceRoom(authHeader, roomId, { deviceId: session.deviceId, sessionId: session.id })',
      'calls.updateVoiceRoomMedia',
      'calls.getVoiceRoom',
      'calls.leaveVoiceRoom(`Bearer ${tokens.accessToken}`, room.id, session.deviceId)',
      'calls.endVoiceRoom(`Bearer ${tokens.accessToken}`, room.id)',
    ]) {
      if (!panel.includes(requiredCall)) throw new Error(`Missing panel lifecycle call: ${requiredCall}`);
    }

    if (!browserApi.includes('leaveVoiceRoom(auth: string | undefined, roomId: string, deviceId: string)')) {
      throw new Error('Browser leave contract does not require deviceId');
    }
    if (!browserApi.includes('json({ deviceId })')) throw new Error('Browser leave contract does not send deviceId');

    for (const route of [
      "@Post('voice-rooms')",
      "@Get('voice-rooms/:id')",
      "@Post('voice-rooms/:id/join')",
      "@Post('voice-rooms/:id/leave')",
      "@Patch('voice-rooms/:id/media')",
      "@Delete('voice-rooms/:id')",
    ]) {
      if (!apiController.includes(route)) throw new Error(`Missing voice-room route: ${route}`);
    }

    if (!panel.includes('tokens?.accessToken') || !panel.includes('session.deviceId') || !panel.includes('session.id')) {
      throw new Error('Panel does not use the established auth/session contract');
    }
    if (!panel.includes('const joinedRoom = joined.data as VoiceRoom') || !panel.includes('setRoom(joinedRoom)')) {
      throw new Error('Panel does not retain the server-returned VoiceRoom');
    }
    if (panel.includes('participants: [{') || panel.includes('room-${conversationId}')) {
      throw new Error('Panel still constructs synthetic room or participant data');
    }
    if (!panel.includes('joinedRoom.participants.find')) throw new Error('Panel does not consume server-returned participants');
    if (!authStore.includes("role: userId === room.ownerId ? 'host' : 'participant'")) {
      throw new Error('Backend owner/host role assignment is missing');
    }
    if (!voiceRoomTest.includes('Host could not assign moderator') || !voiceRoomTest.includes('Host could not end room')) {
      throw new Error('Canonical host behavior is not covered by the voice-room test');
    }

    return { name, passed: true };
  } catch (error: unknown) {
    return { name, passed: false, error: error instanceof Error ? error.message : String(error) };
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const result = testWebVoiceRoomLifecycleContract();
  console.log(result.passed ? `PASS: ${result.name}` : `FAIL: ${result.name}: ${result.error || 'Unknown error'}`);
  if (!result.passed) process.exit(1);
}
