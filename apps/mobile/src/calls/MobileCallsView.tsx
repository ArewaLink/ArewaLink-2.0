import React, { useState, useEffect } from 'react';
import {
  Phone,
  PhoneCall,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneMissed,
  Video,
  Search,
  Plus,
  ArrowUpRight,
  ArrowDownLeft,
  Clock,
  Sparkles,
  Shield,
  PhoneOff,
  UserCheck,
} from 'lucide-react';
import {
  CallSession,
  CallType,
  CallStatus,
  CallEndReason,
  CallHistoryItem,
  ConversationType,
} from '../../../../packages/shared-types/src/index.ts';
import { CallsService } from '../../../api/src/modules/calls/calls.service.ts';
import { ConversationsModule } from '../../../api/src/modules/conversations/conversations.module.ts';
import { RealtimeService } from '../../../api/src/modules/realtime/realtime.service.ts';
import { Avatar, Badge } from '../../../../packages/design-system/src/index.ts';
import { useAuth } from '../../../../src/context/AuthContext.tsx';
import { MobileActiveCallScreen } from './MobileActiveCallScreen.tsx';
import { MobileVoiceRoomScreen } from './MobileVoiceRoomScreen.tsx';

export const MobileCallsView: React.FC = () => {
  const { user } = useAuth();
  const currentUserId = user?.id || 'a1111111-1111-4111-8111-111111111111';

  const [calls, setCalls] = useState<CallHistoryItem[]>([]);
  const [filter, setFilter] = useState<'all' | 'missed' | 'audio' | 'video'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCall, setActiveCall] = useState<CallSession | null>(null);
  const [incomingCall, setIncomingCall] = useState<CallSession | null>(null);
  const [showNewCallModal, setShowNewCallModal] = useState(false);
  const [voiceRoomConversationId, setVoiceRoomConversationId] = useState<string | null>(null);

  const callsService = CallsService.getInstance();
  const realtime = RealtimeService.getInstance();
  const conversationsService = ConversationsModule.getService();

  const handleOpenVoiceRoom = () => {
    const group = conversationsService.getUserConversations(currentUserId).find((conversation) => conversation.type === ConversationType.GROUP);
    if (group) setVoiceRoomConversationId(group.id);
    else alert('Join or create a group before opening a voice room.');
  };

  const loadHistory = async () => {
    try {
      const res = await callsService.getCallHistory(currentUserId);
      if (res.success) {
        setCalls(res.calls);
      }
    } catch {
      // Ignore
    }
  };

  useEffect(() => {
    loadHistory();

    const handleIncoming = (payload: any) => {
      // Find or fetch incoming call
      callsService.getCallSession(currentUserId, payload.callId).then((res) => {
        if (res.success && res.call) {
          setIncomingCall(res.call);
        }
      });
    };

    const handleEnded = (payload: any) => {
      if (incomingCall && incomingCall.id === payload.callId) {
        setIncomingCall(null);
      }
      if (activeCall && activeCall.id === payload.callId) {
        setActiveCall(null);
      }
      loadHistory();
    };

    realtime.on('call:incoming', handleIncoming);
    realtime.on('call:ended', handleEnded);

    return () => {
      realtime.off('call:incoming', handleIncoming);
      realtime.off('call:ended', handleEnded);
    };
  }, [currentUserId]);

  const handleStartCall = async (recipientId: string, type: CallType) => {
    setShowNewCallModal(false);
    const res = await callsService.initiateCall(currentUserId, {
      recipientId,
      type,
    });
    if (res.success && res.call) {
      setActiveCall(res.call);
      loadHistory();

      // Simulate peer answering after 2.5s for seamless interactive experience in simulator
      setTimeout(async () => {
        await callsService.respondToCall(recipientId, res.call!.id, 'ringing');
        setTimeout(async () => {
          await callsService.respondToCall(recipientId, res.call!.id, 'accept');
          await callsService.markConnected(recipientId, res.call!.id);
          const updated = await callsService.getCallSession(currentUserId, res.call!.id);
          if (updated.success && updated.call) {
            setActiveCall(updated.call);
          }
        }, 1800);
      }, 1000);
    }
  };

  const handleAcceptIncoming = async () => {
    if (!incomingCall) return;
    const res = await callsService.respondToCall(currentUserId, incomingCall.id, 'accept');
    if (res.success && res.call) {
      await callsService.markConnected(currentUserId, incomingCall.id);
      const connectedRes = await callsService.getCallSession(currentUserId, incomingCall.id);
      setIncomingCall(null);
      setActiveCall(connectedRes.call || res.call);
      loadHistory();
    }
  };

  const handleDeclineIncoming = async () => {
    if (!incomingCall) return;
    await callsService.respondToCall(currentUserId, incomingCall.id, 'decline');
    setIncomingCall(null);
    loadHistory();
  };

  const handleSimulateIncomingCall = async (type: CallType = CallType.AUDIO) => {
    // Simulate incoming call from Abubakar Sadiq (Admin)
    const adminId = 'a2222222-2222-4222-8222-222222222222';
    const res = await callsService.initiateCall(adminId, {
      recipientId: currentUserId,
      type,
    });
    if (res.success && res.call) {
      setIncomingCall(res.call);
    }
  };

  const filteredCalls = calls.filter((c) => {
    if (filter === 'missed' && c.status !== CallStatus.MISSED) return false;
    if (filter === 'audio' && c.type !== CallType.AUDIO) return false;
    if (filter === 'video' && c.type !== CallType.VIDEO) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchName = c.peer.displayName.toLowerCase().includes(q);
      const matchHandle = c.peer.handle.toLowerCase().includes(q);
      if (!matchName && !matchHandle) return false;
    }
    return true;
  });

  const formatDuration = (secs: number) => {
    if (!secs || secs === 0) return '0s';
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    if (mins === 0) return `${rem}s`;
    return `${mins}m ${rem}s`;
  };

  const formatTimeAgo = (dateStr: string) => {
    try {
      const date = new Date(dateStr);
      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      const diffMins = Math.floor(diffMs / 60000);
      const diffHours = Math.floor(diffMs / 3600000);
      const diffDays = Math.floor(diffMs / 86400000);

      if (diffMins < 1) return 'Just now';
      if (diffMins < 60) return `${diffMins}m ago`;
      if (diffHours < 24) return `${diffHours}h ago`;
      if (diffDays === 1) return 'Yesterday';
      return `${diffDays}d ago`;
    } catch {
      return '';
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#0F1411] text-[#F0F4F2] relative">
      {/* Active Call Modal Overlay */}
      {activeCall && (
        <MobileActiveCallScreen
          currentUserId={currentUserId}
          call={activeCall}
          onClose={() => {
            setActiveCall(null);
            loadHistory();
          }}
        />
      )}
      {voiceRoomConversationId && (
        <MobileVoiceRoomScreen
          currentUserId={currentUserId}
          conversationId={voiceRoomConversationId}
          onClose={() => setVoiceRoomConversationId(null)}
        />
      )}

      {/* Incoming Call Toast / Floating Banner */}
      {incomingCall && (
        <div className="absolute top-2 left-2 right-2 z-40 bg-[#161E1A] border-2 border-[#D4AF37] rounded-2xl p-3 shadow-2xl animate-bounce flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="relative">
              <Avatar name={incomingCall.caller?.displayName || 'Caller'} size="md" />
              <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-[#D4AF37] flex items-center justify-center text-black">
                {incomingCall.type === CallType.VIDEO ? (
                  <Video className="w-2.5 h-2.5" />
                ) : (
                  <Phone className="w-2.5 h-2.5" />
                )}
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-white truncate">
                {incomingCall.caller?.displayName}
              </div>
              <div className="text-[10px] text-[#D4AF37] flex items-center gap-1 font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-[#D4AF37] animate-ping" />
                Incoming {incomingCall.type === CallType.VIDEO ? 'Video' : 'Voice'} Call...
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleDeclineIncoming}
              className="w-8 h-8 rounded-full bg-[#EF4444] text-white flex items-center justify-center shadow hover:bg-red-600 transition-all"
              title="Decline"
            >
              <PhoneOff className="w-4 h-4" />
            </button>
            <button
              onClick={handleAcceptIncoming}
              className="w-8 h-8 rounded-full bg-[#10B981] text-white flex items-center justify-center shadow hover:bg-emerald-600 transition-all animate-pulse"
              title="Accept"
            >
              <Phone className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Calls Header */}
      <div className="p-3 border-b border-[#24322B] bg-[#161E1A] shrink-0">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-white tracking-wide flex items-center gap-1.5">
              <Phone className="w-4 h-4 text-[#D4AF37]" />
              Calls
            </h2>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#0F5A38] text-[#D4AF37] font-semibold">
              HD Voice
            </span>
          </div>

          <button
            onClick={() => setShowNewCallModal(true)}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0F5A38] text-white text-[11px] font-semibold hover:bg-[#15794C] transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Call</span>
          </button>
          <button
            onClick={handleOpenVoiceRoom}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#D4AF37] text-[#0F1411] text-[11px] font-semibold hover:bg-[#E7C85B] transition-all"
          >
            <Users className="w-3.5 h-3.5" />
            <span>Room</span>
          </button>
        </div>

        {/* Search Bar */}
        <div className="relative mb-2">
          <Search className="w-3.5 h-3.5 text-[#9AAFA5] absolute left-2.5 top-2.5" />
          <input
            type="text"
            placeholder="Search call history..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 bg-[#0F1411] border border-[#24322B] rounded-lg text-xs text-white placeholder-[#677E73] focus:outline-none focus:border-[#D4AF37]"
          />
        </div>

        {/* Filter Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-[11px] no-scrollbar">
          {(['all', 'missed', 'audio', 'video'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setFilter(tab)}
              className={`px-2.5 py-1 rounded-full capitalize font-medium transition-all ${
                filter === tab
                  ? 'bg-[#D4AF37] text-black font-semibold'
                  : 'bg-[#0F1411] text-[#9AAFA5] hover:text-white border border-[#24322B]'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Simulator Test Triggers Bar */}
      <div className="px-3 py-2 bg-[#121814] border-b border-[#24322B] flex items-center justify-between gap-2 shrink-0">
        <span className="text-[10px] text-[#9AAFA5] font-mono flex items-center gap-1">
          <Sparkles className="w-3 h-3 text-[#D4AF37]" />
          Simulate:
        </span>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => handleSimulateIncomingCall(CallType.AUDIO)}
            className="px-2 py-0.5 rounded bg-[#161E1A] hover:bg-[#1E2823] border border-[#24322B] text-[10px] text-[#D4AF37] font-medium transition-all"
          >
            + Voice In
          </button>
          <button
            onClick={() => handleSimulateIncomingCall(CallType.VIDEO)}
            className="px-2 py-0.5 rounded bg-[#161E1A] hover:bg-[#1E2823] border border-[#24322B] text-[10px] text-[#D4AF37] font-medium transition-all"
          >
            + Video In
          </button>
        </div>
      </div>

      {/* Call History List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {filteredCalls.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 text-[#9AAFA5] space-y-2">
            <div className="w-12 h-12 rounded-full bg-[#161E1A] flex items-center justify-center text-[#677E73]">
              <PhoneOff className="w-6 h-6" />
            </div>
            <div className="text-xs font-semibold text-white">No calls found</div>
            <p className="text-[11px] text-[#677E73]">
              {filter === 'missed'
                ? 'You have no missed calls'
                : 'Start a crystal-clear encrypted voice or video call with your contacts'}
            </p>
          </div>
        ) : (
          filteredCalls.map((item) => {
            const isMissed = item.status === CallStatus.MISSED;
            const isDeclined = item.status === CallStatus.DECLINED;
            const isCancelled = item.status === CallStatus.CANCELLED;
            const isOutgoing = item.direction === 'outgoing';

            return (
              <div
                key={item.id}
                className="p-2.5 rounded-xl bg-[#161E1A] hover:bg-[#1B2621] border border-[#24322B] transition-all flex items-center justify-between gap-3 group"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar name={item.peer.displayName} size="md" />

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`text-xs font-semibold truncate ${
                          isMissed ? 'text-[#EF4444]' : 'text-white'
                        }`}
                      >
                        {item.peer.displayName}
                      </span>
                      {isMissed && (
                        <span className="text-[9px] px-1 py-0.2 bg-red-500/20 text-[#EF4444] rounded font-semibold">
                          Missed
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 text-[10px] text-[#9AAFA5] mt-0.5">
                      {/* Direction Icon */}
                      {isOutgoing ? (
                        <ArrowUpRight className="w-3 h-3 text-[#3B82F6]" />
                      ) : isMissed ? (
                        <ArrowDownLeft className="w-3 h-3 text-[#EF4444]" />
                      ) : (
                        <ArrowDownLeft className="w-3 h-3 text-[#10B981]" />
                      )}

                      <span>
                        {isOutgoing ? 'Outgoing' : 'Incoming'} • {formatTimeAgo(item.createdAt)}
                      </span>

                      {item.durationSeconds > 0 && (
                        <>
                          <span>•</span>
                          <span className="font-mono text-[#D4AF37]">
                            {formatDuration(item.durationSeconds)}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Quick Call-back Action */}
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => handleStartCall(item.peer.id, item.type)}
                    className="p-2 rounded-lg bg-[#0F1411] hover:bg-[#0F5A38] text-[#9AAFA5] hover:text-white border border-[#24322B] transition-all"
                    title={`Call back with ${item.type}`}
                  >
                    {item.type === CallType.VIDEO ? (
                      <Video className="w-3.5 h-3.5 text-[#D4AF37]" />
                    ) : (
                      <Phone className="w-3.5 h-3.5 text-[#10B981]" />
                    )}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* New Call Quick Modal */}
      {showNewCallModal && (
        <div className="absolute inset-0 z-40 bg-black/75 backdrop-blur-sm flex flex-col justify-end p-3 animate-fadeIn">
          <div className="bg-[#161E1A] border border-[#24322B] rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-[#D4AF37]" />
                Start a New Call
              </h3>
              <button
                onClick={() => setShowNewCallModal(false)}
                className="text-xs text-[#9AAFA5] hover:text-white"
              >
                Cancel
              </button>
            </div>

            <p className="text-[11px] text-[#9AAFA5]">
              Select a contact to initiate a secure encrypted voice or video call:
            </p>

            <div className="space-y-2">
              {[
                {
                  id: 'a2222222-2222-4222-8222-222222222222',
                  name: 'Abubakar Sadiq',
                  handle: 'abubakar_sadiq',
                  role: 'Administrator',
                },
                {
                  id: 'a4444444-4444-4444-8444-444444444444',
                  name: 'Zainab Ahmed',
                  handle: 'zainab_kano',
                  role: 'Doctor & Researcher',
                },
                {
                  id: 'a3333333-3333-4333-8333-333333333333',
                  name: 'Fatima Kabir',
                  handle: 'fatima_mod',
                  role: 'Community Lead',
                },
              ].map((contact) => (
                <div
                  key={contact.id}
                  className="p-2.5 rounded-xl bg-[#0F1411] border border-[#24322B] flex items-center justify-between"
                >
                  <div className="flex items-center gap-2">
                    <Avatar name={contact.name} size="sm" />
                    <div>
                      <div className="text-xs font-bold text-white">{contact.name}</div>
                      <div className="text-[10px] text-[#9AAFA5]">@{contact.handle}</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => handleStartCall(contact.id, CallType.AUDIO)}
                      className="p-1.5 rounded-lg bg-[#161E1A] hover:bg-[#0F5A38] text-[#10B981] hover:text-white border border-[#24322B] transition-all"
                      title="Audio Call"
                    >
                      <Phone className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleStartCall(contact.id, CallType.VIDEO)}
                      className="p-1.5 rounded-lg bg-[#161E1A] hover:bg-[#0F5A38] text-[#D4AF37] hover:text-white border border-[#24322B] transition-all"
                      title="Video Call"
                    >
                      <Video className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
