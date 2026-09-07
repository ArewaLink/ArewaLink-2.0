import React, { useEffect, useState } from 'react';
import { Mic, MicOff, PhoneOff, Video, X } from 'lucide-react';
import { CallsService } from '../../../api/src/modules/calls/calls.service.ts';
import { VoiceRoom, VoiceRoomType } from '../../../../packages/shared-types/src/index.ts';

interface WebVoiceRoomPanelProps {
  conversationId: string;
  currentUserId: string;
  type: VoiceRoomType;
  title: string;
  onClose: () => void;
}

export const WebVoiceRoomPanel: React.FC<WebVoiceRoomPanelProps> = ({ conversationId, currentUserId, type, title, onClose }) => {
  const calls = CallsService.getInstance();
  const [room, setRoom] = useState<VoiceRoom | null>(null);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const deviceId = `web-room-${currentUserId}`;

  useEffect(() => {
    const created = calls.createVoiceRoom(currentUserId, { conversationId, type, title });
    if (!created.success || !created.room) {
      setError(created.error || 'Unable to create room');
      return;
    }
    const joined = calls.joinVoiceRoom(currentUserId, created.room.id, { deviceId });
    if (!joined.success || !joined.room) {
      setError(joined.error || 'Unable to join room');
      return;
    }
    setRoom(joined.room);
    return () => { calls.leaveVoiceRoom(currentUserId, created.room!.id, deviceId); };
  }, [conversationId, currentUserId, title, type]);

  const toggleMute = () => {
    if (!room) return;
    const next = !muted;
    const result = calls.updateVoiceRoomMedia(currentUserId, { roomId: room.id, isMuted: next, isVideoOff: type === 'voice' });
    if (result.success) {
      setMuted(next);
      const refreshed = calls.getVoiceRoom(room.id, currentUserId);
      if (refreshed.room) setRoom(refreshed.room);
    }
  };

  const leave = () => {
    if (room) calls.leaveVoiceRoom(currentUserId, room.id, deviceId);
    onClose();
  };

  const end = () => {
    if (room) calls.endVoiceRoom(currentUserId, room.id);
    onClose();
  };

  return (
    <div className="absolute inset-4 z-30 flex flex-col rounded-2xl border border-[#D4AF37]/40 bg-[#0F1411] p-5 text-white shadow-2xl">
      <div className="flex items-center justify-between border-b border-[#24322B] pb-3">
        <div><p className="text-sm font-bold">{title}</p><p className="text-[11px] text-[#9AAFA5]">{type === 'video' ? 'Group video room' : 'Group voice room'} · server-authoritative</p></div>
        <button type="button" onClick={leave} className="rounded-lg p-2 text-[#9AAFA5] hover:bg-[#24322B]" aria-label="Close room"><X className="h-4 w-4" /></button>
      </div>
      {error ? <p className="py-8 text-center text-sm text-[#FCA5A5]">{error}</p> : !room ? <p className="py-8 text-center text-sm text-[#9AAFA5]">Joining room...</p> : <>
        <div className="flex-1 space-y-2 overflow-y-auto py-4">{room.participants.filter((participant) => participant.state === 'active').map((participant) => <div key={participant.userId} className="flex items-center justify-between rounded-xl border border-[#24322B] bg-[#161E1A] px-3 py-2"><span className="text-xs">{participant.userId === currentUserId ? 'You' : participant.userId}</span><span className="text-[10px] text-[#9AAFA5]">{participant.role}{participant.isMuted ? ' · muted' : ''}</span></div>)}</div>
        <div className="flex items-center justify-center gap-3 border-t border-[#24322B] pt-4"><button type="button" onClick={toggleMute} className="rounded-full bg-[#161E1A] p-3 text-[#D4AF37]" aria-label={muted ? 'Unmute' : 'Mute'}>{muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}</button>{type === 'video' && <button type="button" className="rounded-full bg-[#161E1A] p-3 text-[#D4AF37]" aria-label="Toggle camera"><Video className="h-5 w-5" /></button>}<button type="button" onClick={leave} className="rounded-full bg-[#B83A3A] p-3 text-white" aria-label="Leave room"><PhoneOff className="h-5 w-5" /></button>{room.ownerId === currentUserId && <button type="button" onClick={end} className="rounded-lg bg-[#D4AF37] px-3 py-2 text-xs font-bold text-[#0F1411]">End room</button>}</div>
      </>}
    </div>
  );
};
