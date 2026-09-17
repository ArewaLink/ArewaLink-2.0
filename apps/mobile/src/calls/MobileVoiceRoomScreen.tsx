import React, { useEffect, useState } from 'react';
import { Mic, MicOff, PhoneOff, X } from 'lucide-react';
import { BrowserCallsService as CallsService } from '../../../../src/lib/browserApi.ts';
import { VoiceRoom } from '../../../../packages/shared-types/src/index.ts';

interface MobileVoiceRoomScreenProps {
  currentUserId: string;
  conversationId: string;
  onClose: () => void;
}

export const MobileVoiceRoomScreen: React.FC<MobileVoiceRoomScreenProps> = ({ currentUserId, conversationId, onClose }) => {
  const calls = CallsService.getInstance();
  const [room, setRoom] = useState<VoiceRoom | null>(null);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const deviceId = `mobile-room-${currentUserId}`;

  useEffect(() => {
    let createdRoomId: string | undefined;
    void (async () => {
      const created = await calls.createVoiceRoom(currentUserId, { conversationId, type: 'voice', title: 'Group voice room' });
      if (!created.success || !created.data) { setError(created.error || 'Unable to create room'); return; }
      createdRoomId = created.data.id;
      const joined = await calls.joinVoiceRoom(currentUserId, created.data.id, { deviceId });
      if (!joined.success || !joined.data) { setError(joined.error || 'Unable to join room'); return; }
      setRoom(joined.data);
    })();
    return () => { if (createdRoomId) void calls.leaveVoiceRoom(currentUserId, createdRoomId, deviceId); };
  }, [conversationId, currentUserId]);

  const toggleMute = async () => {
    if (!room) return;
    const result = await calls.updateVoiceRoomMedia(currentUserId, room.id, { isMuted: !muted, isVideoOff: true });
    if (result.success) { setMuted(!muted); const updated = await calls.getVoiceRoom(currentUserId, room.id); setRoom(updated.data || room); }
  };

  const leave = () => { if (room) void calls.leaveVoiceRoom(currentUserId, room.id, deviceId); onClose(); };
  const end = () => { if (room) void calls.endVoiceRoom(currentUserId, room.id); onClose(); };

  return <div className="absolute inset-0 z-50 bg-[#0A0E0C] p-5 text-white">
    <div className="flex items-center justify-between border-b border-[#24322B] pb-3"><div><h2 className="text-sm font-bold">Group Voice Room</h2><p className="text-[10px] text-[#9AAFA5]">Server-authoritative participant state</p></div><button onClick={leave} aria-label="Close room"><X className="h-5 w-5 text-[#9AAFA5]" /></button></div>
    {error ? <p className="py-10 text-center text-xs text-red-300">{error}</p> : !room ? <p className="py-10 text-center text-xs text-[#9AAFA5]">Joining room...</p> : <><div className="space-y-2 py-5">{room.participants.filter((participant) => participant.state === 'active').map((participant) => <div key={participant.userId} className="flex items-center justify-between rounded-xl border border-[#24322B] bg-[#161E1A] p-3"><span className="text-xs">{participant.userId === currentUserId ? 'You' : participant.userId}</span><span className="text-[10px] text-[#9AAFA5]">{participant.role}{participant.isMuted ? ' · muted' : ''}</span></div>)}</div><div className="absolute bottom-8 left-0 right-0 flex justify-center gap-3"><button onClick={toggleMute} aria-label={muted ? 'Unmute' : 'Mute'} className="rounded-full bg-[#161E1A] p-4 text-[#D4AF37]">{muted ? <MicOff /> : <Mic />}</button><button onClick={leave} aria-label="Leave room" className="rounded-full bg-[#B83A3A] p-4 text-white"><PhoneOff /></button>{room.ownerId === currentUserId && <button onClick={end} className="rounded-lg bg-[#D4AF37] px-3 text-xs font-bold text-[#0F1411]">End</button>}</div></>}
  </div>;
};
