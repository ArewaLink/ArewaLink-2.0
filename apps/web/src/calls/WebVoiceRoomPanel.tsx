import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, PhoneOff, Video, X } from 'lucide-react';
import { BrowserCallsService } from '../../../../src/lib/browserApi.ts';
import { useAuth } from '../../../../src/context/AuthContext.tsx';
import { VoiceRoom, VoiceRoomType } from '../../../../packages/shared-types/src/index.ts';

interface WebVoiceRoomPanelProps {
  conversationId: string;
  currentUserId: string;
  type: VoiceRoomType;
  title: string;
  onClose: () => void;
}

const calls = BrowserCallsService.getInstance();

export const WebVoiceRoomPanel: React.FC<WebVoiceRoomPanelProps> = ({ conversationId, currentUserId, type, title, onClose }) => {
  const { isLoading, tokens, user, session } = useAuth();
  const [room, setRoom] = useState<VoiceRoom | null>(null);
  const [muted, setMuted] = useState(false);
  const [videoOff, setVideoOff] = useState(type === 'voice');
  const [error, setError] = useState<string | null>(null);
  const leavingRef = useRef(false);

  useEffect(() => {
    if (isLoading || !tokens?.accessToken || !user || !session) return;
    let cancelled = false;
    let roomId: string | undefined;
    const authHeader = `Bearer ${tokens.accessToken}`;

    const startRoom = async () => {
      try {
        const created = await calls.createVoiceRoom(authHeader, { conversationId, type, title });
        if (!created.success || !created.data) throw new Error(created.error?.message || 'Unable to create voice room');
        roomId = created.data.id;
        const joined = await calls.joinVoiceRoom(authHeader, roomId, { deviceId: session.deviceId, sessionId: session.id });
        if (!joined.success || !joined.data) throw new Error(joined.error?.message || 'Unable to join voice room');
        if (cancelled) {
          await calls.leaveVoiceRoom(authHeader, roomId, session.deviceId);
          return;
        }
        const joinedRoom = joined.data as VoiceRoom;
        const participant = joinedRoom.participants.find((item) => item.userId === currentUserId);
        setMuted(participant?.isMuted || false);
        setVideoOff(participant?.isVideoOff ?? type === 'voice');
        setRoom(joinedRoom);
      } catch (caught) {
        if (!cancelled) setError(caught instanceof Error ? caught.message : 'Unable to join voice room');
      }
    };

    void startRoom();
    return () => {
      cancelled = true;
      if (roomId && !leavingRef.current) void calls.leaveVoiceRoom(authHeader, roomId, session.deviceId);
    };
  }, [conversationId, currentUserId, isLoading, session, title, tokens, type, user]);

  const toggleMute = () => {
    if (!room || !tokens?.accessToken || !session) return;
    const nextMuted = !muted;
    void calls.updateVoiceRoomMedia(`Bearer ${tokens.accessToken}`, room.id, { isMuted: nextMuted, isVideoOff: videoOff })
      .then(async (updated) => {
        if (!updated.success) throw new Error(updated.error?.message || 'Unable to update microphone state');
        const refreshed = await calls.getVoiceRoom(`Bearer ${tokens.accessToken}`, room.id);
        if (refreshed.success && refreshed.data) {
          const nextRoom = refreshed.data as VoiceRoom;
          setRoom(nextRoom);
          setMuted(nextRoom.participants.find((item) => item.userId === currentUserId)?.isMuted || false);
        }
      })
      .catch((caught) => setError(caught instanceof Error ? caught.message : 'Unable to update microphone state'));
  };

  const toggleVideo = () => {
    if (!room || !tokens?.accessToken || !session) return;
    const nextVideoOff = !videoOff;
    void calls.updateVoiceRoomMedia(`Bearer ${tokens.accessToken}`, room.id, { isMuted: muted, isVideoOff: nextVideoOff })
      .then(async (updated) => {
        if (!updated.success) throw new Error(updated.error?.message || 'Unable to update camera state');
        const refreshed = await calls.getVoiceRoom(`Bearer ${tokens.accessToken}`, room.id);
        if (refreshed.success && refreshed.data) {
          const nextRoom = refreshed.data as VoiceRoom;
          setRoom(nextRoom);
          setVideoOff(nextRoom.participants.find((item) => item.userId === currentUserId)?.isVideoOff ?? nextVideoOff);
        }
      })
      .catch((caught) => setError(caught instanceof Error ? caught.message : 'Unable to update camera state'));
  };

  const leave = async () => {
    if (room && tokens?.accessToken && session) {
      leavingRef.current = true;
      await calls.leaveVoiceRoom(`Bearer ${tokens.accessToken}`, room.id, session.deviceId);
    }
    onClose();
  };

  const end = async () => {
    if (room && tokens?.accessToken) {
      leavingRef.current = true;
      await calls.endVoiceRoom(`Bearer ${tokens.accessToken}`, room.id);
    }
    onClose();
  };

  return (
    <div className="absolute inset-4 z-30 flex flex-col rounded-2xl border border-[#D4AF37]/40 bg-[#0F1411] p-5 text-white shadow-2xl">
      <div className="flex items-center justify-between border-b border-[#24322B] pb-3">
        <div><p className="text-sm font-bold">{title}</p><p className="text-[11px] text-[#9AAFA5]">{type === 'video' ? 'Group video room' : 'Group voice room'} · server-authoritative</p></div>
        <button type="button" onClick={() => void leave()} className="rounded-lg p-2 text-[#9AAFA5] hover:bg-[#24322B]" aria-label="Close room"><X className="h-4 w-4" /></button>
      </div>
      {error ? <p className="py-8 text-center text-sm text-[#FCA5A5]">{error}</p> : !room ? <p className="py-8 text-center text-sm text-[#9AAFA5]">Joining room...</p> : <>
        <div className="flex-1 space-y-2 overflow-y-auto py-4">{room.participants.filter((participant) => participant.state === 'active').map((participant) => <div key={participant.userId} className="flex items-center justify-between rounded-xl border border-[#24322B] bg-[#161E1A] px-3 py-2"><span className="text-xs">{participant.userId === currentUserId ? 'You' : participant.userId}</span><span className="text-[10px] text-[#9AAFA5]">{participant.role}{participant.isMuted ? ' · muted' : ''}</span></div>)}</div>
        <div className="flex items-center justify-center gap-3 border-t border-[#24322B] pt-4"><button type="button" onClick={toggleMute} className="rounded-full bg-[#161E1A] p-3 text-[#D4AF37]" aria-label={muted ? 'Unmute' : 'Mute'}>{muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}</button>{type === 'video' && <button type="button" onClick={toggleVideo} className="rounded-full bg-[#161E1A] p-3 text-[#D4AF37]" aria-label={videoOff ? 'Turn camera on' : 'Turn camera off'}><Video className="h-5 w-5" /></button>}<button type="button" onClick={() => void leave()} className="rounded-full bg-[#B83A3A] p-3 text-white" aria-label="Leave room"><PhoneOff className="h-5 w-5" /></button>{room.ownerId === currentUserId && <button type="button" onClick={() => void end()} className="rounded-lg bg-[#D4AF37] px-3 py-2 text-xs font-bold text-[#0F1411]">End room</button>}</div>
      </>}
    </div>
  );
};
