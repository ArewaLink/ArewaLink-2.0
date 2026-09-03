import React, { useState } from 'react';
import { FileCode2, Radio, CheckCircle2, ChevronRight } from 'lucide-react';

export const ContractsViewer: React.FC = () => {
  const [selectedTab, setSelectedTab] = useState<'rest' | 'realtime'>('rest');

  const restEndpoints = [
    {
      method: 'GET',
      path: '/api/v1/health',
      desc: 'System health probe and database/redis status check',
      response: {
        success: true,
        statusCode: 200,
        data: {
          status: 'ok',
          uptime: 1420.5,
          timestamp: '2026-09-01T14:50:00.000Z',
          services: { database: 'connected', redis: 'connected' },
        },
        meta: { timestamp: '2026-09-01T14:50:00.000Z', requestId: 'req_01h8x' },
      },
    },
    {
      method: 'POST',
      path: '/api/v1/auth/login',
      desc: 'Authenticate user by phone and password',
      response: {
        success: true,
        statusCode: 200,
        data: {
          user: { id: 'usr_01h', fullName: 'Amina Yusuf', phoneNumber: '+2348012345678' },
          tokens: { accessToken: 'eyJhbGci...', refreshToken: 'rsh_9x...', expiresIn: 900 },
        },
        meta: { timestamp: '2026-09-01T14:50:00.000Z', requestId: 'req_02h9y' },
      },
    },
    {
      method: 'GET',
      path: '/api/v1/conversations',
      desc: 'List user active 1-to-1 and group conversations',
      response: {
        success: true,
        statusCode: 200,
        data: [
          {
            id: 'cnv_01',
            type: 'direct',
            members: [{ userId: 'usr_01', role: 'member' }, { userId: 'usr_02', role: 'member' }],
            lastMessage: { content: 'Sannu!', createdAt: '2026-09-01T14:45:00.000Z' },
          },
        ],
        meta: { timestamp: '2026-09-01T14:50:00.000Z', requestId: 'req_03k1z' },
      },
    },
  ];

  const realtimeEvents = [
    {
      event: 'message:received',
      direction: 'Server -> Client',
      desc: 'New inbound direct or group chat message payload',
      payload: {
        event: 'message:received',
        data: {
          id: 'msg_01h...',
          conversationId: 'cnv_01h...',
          senderId: 'usr_02h...',
          content: 'Ina kwana! Ya aiki?',
          type: 'text',
          status: 'sent',
          createdAt: '2026-09-01T14:51:00.000Z',
        },
        timestamp: 1788264000000,
      },
    },
    {
      event: 'presence:update',
      direction: 'Server -> Client',
      desc: 'Broadcast of user online/offline/last-seen status change',
      payload: {
        event: 'presence:update',
        data: {
          userId: 'usr_02h...',
          status: 'online',
          lastSeenAt: '2026-09-01T14:51:22.000Z',
        },
        timestamp: 1788264000000,
      },
    },
    {
      event: 'typing:indicator',
      direction: 'Bidirectional',
      desc: 'Real-time typing activity status notification',
      payload: {
        event: 'typing:indicator',
        data: {
          conversationId: 'cnv_01h...',
          userId: 'usr_02h...',
          isTyping: true,
        },
        timestamp: 1788264000000,
      },
    },
    {
      event: 'call:signal',
      direction: 'Bidirectional (Signaling)',
      desc: 'WebRTC audio/video call SDP and ICE candidate relay',
      payload: {
        event: 'call:signal',
        data: {
          callId: 'call_99x...',
          conversationId: 'cnv_01h...',
          callerId: 'usr_01h...',
          targetUserId: 'usr_02h...',
          type: 'audio',
        },
        timestamp: 1788264000000,
      },
    },
  ];

  return (
    <div className="space-y-6">
      {/* Tab Switcher */}
      <div className="flex items-center justify-between border-b border-[#24322B] pb-4">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <FileCode2 className="w-5 h-5 text-[#D4AF37]" />
            Contract Specifications
          </h2>
          <p className="text-xs text-[#9AAFA5] mt-0.5">
            Strict TypeScript envelope definitions for REST API and WebSocket events.
          </p>
        </div>

        <div className="flex bg-[#161E1A] p-1 rounded-lg border border-[#24322B]">
          <button
            onClick={() => setSelectedTab('rest')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all ${
              selectedTab === 'rest'
                ? 'bg-[#0F5A38] text-white shadow'
                : 'text-[#9AAFA5] hover:text-white'
            }`}
          >
            REST Envelopes
          </button>
          <button
            onClick={() => setSelectedTab('realtime')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all ${
              selectedTab === 'realtime'
                ? 'bg-[#0F5A38] text-white shadow'
                : 'text-[#9AAFA5] hover:text-white'
            }`}
          >
            Realtime WS Events
          </button>
        </div>
      </div>

      {/* REST Endpoints Section */}
      {selectedTab === 'rest' && (
        <div className="space-y-4">
          {restEndpoints.map((ep, idx) => (
            <div
              key={idx}
              className="p-5 rounded-xl bg-[#161E1A] border border-[#24322B] space-y-3"
            >
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center space-x-2.5">
                  <span
                    className={`px-2 py-0.5 text-xs font-mono font-bold rounded ${
                      ep.method === 'GET'
                        ? 'bg-blue-900/40 text-blue-400 border border-blue-800'
                        : 'bg-emerald-900/40 text-emerald-400 border border-emerald-800'
                    }`}
                  >
                    {ep.method}
                  </span>
                  <code className="text-xs font-mono font-bold text-white">{ep.path}</code>
                </div>
                <span className="text-xs text-[#9AAFA5]">{ep.desc}</span>
              </div>

              <div className="bg-[#0F1411] p-3 rounded-lg border border-[#24322B] overflow-x-auto">
                <div className="text-[10px] text-[#677E73] font-mono mb-1">// Standard Response Schema:</div>
                <pre className="text-xs font-mono text-[#D2E8DD]">
                  {JSON.stringify(ep.response, null, 2)}
                </pre>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Realtime WS Events Section */}
      {selectedTab === 'realtime' && (
        <div className="space-y-4">
          {realtimeEvents.map((evt, idx) => (
            <div
              key={idx}
              className="p-5 rounded-xl bg-[#161E1A] border border-[#24322B] space-y-3"
            >
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center space-x-2.5">
                  <Radio className="w-4 h-4 text-[#D4AF37]" />
                  <code className="text-xs font-mono font-bold text-[#D4AF37]">{evt.event}</code>
                </div>
                <span className="text-xs text-[#9AAFA5] bg-[#0F1411] px-2 py-0.5 rounded border border-[#24322B]">
                  {evt.direction}
                </span>
              </div>

              <p className="text-xs text-[#9AAFA5]">{evt.desc}</p>

              <div className="bg-[#0F1411] p-3 rounded-lg border border-[#24322B] overflow-x-auto">
                <div className="text-[10px] text-[#677E73] font-mono mb-1">// Typed WebSocket Frame:</div>
                <pre className="text-xs font-mono text-[#A5D2BC]">
                  {JSON.stringify(evt.payload, null, 2)}
                </pre>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
