import React, { useState, useEffect } from 'react';
import {
  Phone,
  PhoneOff,
  Mic,
  MicOff,
  Video as VideoIcon,
  VideoOff,
  Volume2,
  VolumeX,
  RotateCcw,
  Sparkles,
  Shield,
  Clock,
  Wifi,
} from 'lucide-react';
import { CallSession, CallType, CallStatus, CallEndReason } from '../../../../packages/shared-types/src/index.ts';
import { BrowserCallsService as CallsService } from '../../../../src/lib/browserApi.ts';
import { Avatar } from '../../../../packages/design-system/src/index.ts';

interface MobileActiveCallScreenProps {
  currentUserId: string;
  call: CallSession;
  onClose: () => void;
}

export const MobileActiveCallScreen: React.FC<MobileActiveCallScreenProps> = ({
  currentUserId,
  call: initialCall,
  onClose,
}) => {
  const [call, setCall] = useState<CallSession>(initialCall);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(initialCall.type === CallType.AUDIO);
  const [isSpeakerOn, setIsSpeakerOn] = useState(false);
  const [duration, setDuration] = useState(0);

  const callsService = CallsService.getInstance();
  const isCaller = call.callerId === currentUserId;
  const peer = isCaller ? call.recipient : call.caller;

  // Track call timer when status is CONNECTED
  useEffect(() => {
    let timer: NodeJS.Timeout | null = null;
    if (call.status === CallStatus.CONNECTED) {
      timer = setInterval(() => {
        setDuration((prev) => prev + 1);
      }, 1000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [call.status]);

  // Format seconds to mm:ss
  const formatDuration = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const remaining = secs % 60;
    return `${mins.toString().padStart(2, '0')}:${remaining.toString().padStart(2, '0')}`;
  };

  const handleToggleMute = async () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    await callsService.updateMediaState(currentUserId, {
      callId: call.id,
      isMuted: nextMuted,
      isVideoOff,
    });
  };

  const handleToggleVideo = async () => {
    const nextVideoOff = !isVideoOff;
    setIsVideoOff(nextVideoOff);
    await callsService.updateMediaState(currentUserId, {
      callId: call.id,
      isMuted,
      isVideoOff: nextVideoOff,
    });
  };

  const handleEndCall = async () => {
    await callsService.endCall(currentUserId, call.id, CallEndReason.NORMAL);
    onClose();
  };

  const getStatusText = () => {
    switch (call.status) {
      case CallStatus.INITIATING:
        return 'Connecting call...';
      case CallStatus.RINGING:
        return isCaller ? 'Ringing...' : 'Incoming call...';
      case CallStatus.ACCEPTED:
      case CallStatus.CONNECTING:
        return 'Establishing secure media link...';
      case CallStatus.CONNECTED:
        return formatDuration(duration);
      case CallStatus.DECLINED:
        return 'Call declined';
      case CallStatus.MISSED:
        return 'Missed call';
      case CallStatus.TIMEOUT:
        return 'No answer';
      case CallStatus.BUSY:
        return 'User busy';
      case CallStatus.CANCELLED:
        return 'Call cancelled';
      case CallStatus.ENDED:
        return 'Call ended';
      default:
        return call.status;
    }
  };

  return (
    <div className="absolute inset-0 z-50 bg-[#0A0E0C] flex flex-col text-white select-none overflow-hidden">
      {/* Top Status & Security Bar */}
      <div className="px-5 pt-8 pb-3 flex items-center justify-between text-xs text-[#9AAFA5] shrink-0 bg-gradient-to-b from-black/80 to-transparent">
        <div className="flex items-center gap-1.5 text-[#10B981]">
          <Shield className="w-3.5 h-3.5 text-[#D4AF37]" />
          <span className="text-[11px] font-medium tracking-wide">End-to-End Encrypted</span>
        </div>
        <div className="flex items-center gap-2">
          <Wifi className="w-3.5 h-3.5 text-[#10B981]" />
          <span className="text-[11px] font-mono text-[#D4AF37] uppercase">{call.type}</span>
        </div>
      </div>

      {/* Main Content Area: Video Preview or Audio Avatar */}
      <div className="flex-1 flex flex-col items-center justify-center relative p-6">
        {call.type === CallType.VIDEO && !isVideoOff ? (
          <div className="w-full h-full relative rounded-2xl overflow-hidden bg-[#161E1A] border border-[#24322B] flex items-center justify-center">
            {/* Simulated Remote Video Stream */}
            <div className="text-center space-y-3 z-10">
              <Avatar name={peer?.displayName || 'Peer'} size="xl" />
              <div className="text-sm font-bold text-white">{peer?.displayName}</div>
              <div className="text-xs text-[#9AAFA5] flex items-center justify-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#10B981] animate-pulse" />
                <span>HD Video Stream (WebRTC H.264 / VP8)</span>
              </div>
            </div>

            {/* Simulated Local Picture-in-Picture window */}
            <div className="absolute top-4 right-4 w-24 h-36 bg-[#0F1411] border-2 border-[#D4AF37]/50 rounded-xl overflow-hidden flex flex-col items-center justify-center shadow-lg">
              <div className="w-8 h-8 rounded-full bg-[#0F5A38] text-white text-[10px] font-bold flex items-center justify-center mb-1">
                You
              </div>
              <span className="text-[9px] text-[#9AAFA5]">Self View</span>
            </div>
          </div>
        ) : (
          <div className="text-center space-y-4">
            <div className="relative inline-block">
              <div className="w-32 h-32 rounded-full bg-gradient-to-tr from-[#0F5A38] to-[#1E3A2B] p-1 shadow-2xl flex items-center justify-center border-2 border-[#D4AF37]/40">
                <Avatar name={peer?.displayName || 'Peer'} size="xl" />
              </div>
              {call.status === CallStatus.CONNECTED && (
                <span className="absolute bottom-1 right-1 w-6 h-6 rounded-full bg-[#10B981] border-2 border-[#0A0E0C] flex items-center justify-center">
                  <Phone className="w-3 h-3 text-white" />
                </span>
              )}
            </div>

            <div>
              <h3 className="text-xl font-bold text-white tracking-tight">{peer?.displayName}</h3>
              <p className="text-xs text-[#9AAFA5] mt-0.5 font-mono">@{peer?.handle}</p>
            </div>

            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#161E1A] border border-[#24322B] text-xs font-medium text-[#D4AF37]">
              {call.status === CallStatus.CONNECTED ? (
                <Clock className="w-3.5 h-3.5 text-[#10B981]" />
              ) : (
                <span className="w-2 h-2 rounded-full bg-[#D4AF37] animate-ping" />
              )}
              <span>{getStatusText()}</span>
            </div>
          </div>
        )}
      </div>

      {/* In-Call Action Dock */}
      <div className="px-6 pb-10 pt-4 bg-gradient-to-t from-black/90 to-transparent shrink-0">
        <div className="grid grid-cols-4 gap-3 max-w-[280px] mx-auto mb-6">
          {/* Mute Button */}
          <button
            onClick={handleToggleMute}
            className={`flex flex-col items-center gap-1.5 p-3 rounded-2xl transition-all ${
              isMuted
                ? 'bg-[#EF4444] text-white shadow-lg shadow-red-500/30'
                : 'bg-[#161E1A] text-[#F0F4F2] hover:bg-[#24322B]'
            }`}
          >
            {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            <span className="text-[10px] font-medium">{isMuted ? 'Muted' : 'Mute'}</span>
          </button>

          {/* Video Toggle Button */}
          <button
            onClick={handleToggleVideo}
            className={`flex flex-col items-center gap-1.5 p-3 rounded-2xl transition-all ${
              isVideoOff
                ? 'bg-[#161E1A] text-[#9AAFA5]'
                : 'bg-[#0F5A38] text-white shadow-lg shadow-emerald-700/30'
            }`}
          >
            {isVideoOff ? <VideoOff className="w-5 h-5" /> : <VideoIcon className="w-5 h-5" />}
            <span className="text-[10px] font-medium">{isVideoOff ? 'Video Off' : 'Video'}</span>
          </button>

          {/* Speaker Button */}
          <button
            onClick={() => setIsSpeakerOn(!isSpeakerOn)}
            className={`flex flex-col items-center gap-1.5 p-3 rounded-2xl transition-all ${
              isSpeakerOn
                ? 'bg-[#D4AF37] text-black font-semibold'
                : 'bg-[#161E1A] text-[#F0F4F2] hover:bg-[#24322B]'
            }`}
          >
            {isSpeakerOn ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
            <span className="text-[10px] font-medium">Speaker</span>
          </button>

          {/* Flip / Switch Camera Button */}
          <button
            onClick={() => {}}
            className="flex flex-col items-center gap-1.5 p-3 rounded-2xl bg-[#161E1A] text-[#F0F4F2] hover:bg-[#24322B] transition-all"
          >
            <RotateCcw className="w-5 h-5" />
            <span className="text-[10px] font-medium">Flip</span>
          </button>
        </div>

        {/* End Call Button */}
        <div className="flex justify-center">
          <button
            onClick={handleEndCall}
            className="w-16 h-16 rounded-full bg-[#EF4444] text-white flex items-center justify-center shadow-xl shadow-red-600/40 hover:bg-[#DC2626] active:scale-95 transition-all"
            title="End Call"
          >
            <PhoneOff className="w-7 h-7" />
          </button>
        </div>
      </div>
    </div>
  );
};
