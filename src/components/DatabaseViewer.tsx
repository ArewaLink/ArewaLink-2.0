import React, { useState } from 'react';
import { Database, KeyRound, Table, CheckCircle2 } from 'lucide-react';

export const DatabaseViewer: React.FC = () => {
  const [selectedEntity, setSelectedEntity] = useState<string>('users');

  const entities: Record<string, {
    tableName: string;
    description: string;
    columns: Array<{ name: string; type: string; constraints: string; desc: string }>;
    indexes: string[];
  }> = {
    users: {
      tableName: 'users',
      description: 'Authoritative user identity records, authentication credentials, and account profiles.',
      columns: [
        { name: 'id', type: 'UUID', constraints: 'PRIMARY KEY DEFAULT gen_random_uuid()', desc: 'Unique identifier' },
        { name: 'phone_number', type: 'VARCHAR(20)', constraints: 'UNIQUE NOT NULL', desc: 'E.164 phone identifier' },
        { name: 'email', type: 'VARCHAR(255)', constraints: 'UNIQUE', desc: 'Optional user email' },
        { name: 'password_hash', type: 'VARCHAR(255)', constraints: 'NOT NULL', desc: 'Argon2id/Bcrypt hash' },
        { name: 'full_name', type: 'VARCHAR(100)', constraints: 'NOT NULL', desc: 'Display name' },
        { name: 'avatar_url', type: 'TEXT', constraints: 'NULL', desc: 'CDN avatar link' },
        { name: 'status_message', type: 'VARCHAR(160)', constraints: 'NULL', desc: 'Custom bio/status' },
        { name: 'role', type: 'user_role', constraints: "DEFAULT 'user' NOT NULL", desc: 'RBAC system role' },
        { name: 'is_verified', type: 'BOOLEAN', constraints: 'DEFAULT false NOT NULL', desc: 'Phone verification flag' },
        { name: 'created_at', type: 'TIMESTAMPTZ', constraints: 'DEFAULT CURRENT_TIMESTAMP', desc: 'UTC creation timestamp' },
        { name: 'updated_at', type: 'TIMESTAMPTZ', constraints: 'DEFAULT CURRENT_TIMESTAMP', desc: 'UTC last update timestamp' },
      ],
      indexes: ['idx_users_phone ON users(phone_number)', 'idx_users_email ON users(email)'],
    },
    conversations: {
      tableName: 'conversations',
      description: 'Thread records for direct 1-to-1, group, and community messaging channels.',
      columns: [
        { name: 'id', type: 'UUID', constraints: 'PRIMARY KEY DEFAULT gen_random_uuid()', desc: 'Unique thread ID' },
        { name: 'type', type: 'conversation_type', constraints: "DEFAULT 'direct' NOT NULL", desc: 'Thread classification (direct, group, channel)' },
        { name: 'title', type: 'VARCHAR(100)', constraints: 'NULL', desc: 'Group or channel title' },
        { name: 'description', type: 'VARCHAR(500)', constraints: 'NULL', desc: 'Group topic or description (Step 09)' },
        { name: 'avatar_url', type: 'TEXT', constraints: 'NULL', desc: 'Group avatar icon' },
        { name: 'created_by', type: 'UUID', constraints: 'REFERENCES users(id)', desc: 'Creator user ID' },
        { name: 'owner_id', type: 'UUID', constraints: 'REFERENCES accounts(id) ON DELETE SET NULL', desc: 'Current group owner ID (Step 09)' },
        { name: 'status', type: 'VARCHAR(30)', constraints: "DEFAULT 'active' NOT NULL", desc: 'Lifecycle status: active, archived, disbanded (Step 09)' },
        { name: 'settings', type: 'JSONB', constraints: "DEFAULT '{\"onlyAdminsCanPost\": false, ...}' NOT NULL", desc: 'Group settings & restrictions (Step 09)' },
        { name: 'last_message_id', type: 'UUID', constraints: 'NULL', desc: 'Latest message pointer' },
        { name: 'created_at', type: 'TIMESTAMPTZ', constraints: 'DEFAULT CURRENT_TIMESTAMP', desc: 'Creation time' },
        { name: 'updated_at', type: 'TIMESTAMPTZ', constraints: 'DEFAULT CURRENT_TIMESTAMP', desc: 'Activity timestamp' },
      ],
      indexes: [
        'idx_conversations_type ON conversations(type)',
        'idx_conversations_updated_at ON conversations(updated_at DESC)',
        'idx_conversations_owner ON conversations(owner_id)',
        'idx_conversations_status ON conversations(status)',
      ],
    },
    conversation_members: {
      tableName: 'conversation_members',
      description: 'Membership relations, participant roles, and unread cursor tracking.',
      columns: [
        { name: 'id', type: 'UUID', constraints: 'PRIMARY KEY DEFAULT gen_random_uuid()', desc: 'Membership ID' },
        { name: 'conversation_id', type: 'UUID', constraints: 'REFERENCES conversations(id) ON DELETE CASCADE', desc: 'Parent thread' },
        { name: 'user_id', type: 'UUID', constraints: 'REFERENCES users(id) ON DELETE CASCADE', desc: 'Member user ID' },
        { name: 'role', type: 'conversation_member_role', constraints: "DEFAULT 'member' NOT NULL", desc: 'Owner, Admin, Member (Step 09 RBAC)' },
        { name: 'invited_by', type: 'UUID', constraints: 'REFERENCES accounts(id) ON DELETE SET NULL', desc: 'Inviting user UUID (Step 09)' },
        { name: 'status', type: 'VARCHAR(30)', constraints: "DEFAULT 'active' NOT NULL", desc: 'Membership state: active, left, removed (Step 09)' },
        { name: 'joined_at', type: 'TIMESTAMPTZ', constraints: 'DEFAULT CURRENT_TIMESTAMP', desc: 'Join timestamp' },
        { name: 'left_at', type: 'TIMESTAMPTZ', constraints: 'NULL', desc: 'Voluntary leave or removal timestamp (Step 09)' },
        { name: 'last_read_message_id', type: 'UUID', constraints: 'NULL', desc: 'Read cursor pointer' },
        { name: 'is_muted', type: 'BOOLEAN', constraints: 'DEFAULT false NOT NULL', desc: 'Notification mute' },
      ],
      indexes: [
        'idx_conv_members_user ON conversation_members(user_id)',
        'idx_conv_members_conv ON conversation_members(conversation_id)',
        'idx_conv_members_status ON conversation_members(conversation_id, status)',
        'idx_conv_members_role ON conversation_members(conversation_id, role)',
        'idx_conv_members_user_active ON conversation_members(user_id, status) WHERE status = active',
        'UNIQUE(conversation_id, user_id)',
      ],
    },
    messages: {
      tableName: 'messages',
      description: 'Durable message content, message status tracking, and reply threads.',
      columns: [
        { name: 'id', type: 'UUID', constraints: 'PRIMARY KEY DEFAULT gen_random_uuid()', desc: 'Message ID' },
        { name: 'conversation_id', type: 'UUID', constraints: 'REFERENCES conversations(id) ON DELETE CASCADE', desc: 'Parent thread ID' },
        { name: 'sender_id', type: 'UUID', constraints: 'REFERENCES users(id) ON DELETE SET NULL', desc: 'Author user ID' },
        { name: 'content', type: 'TEXT', constraints: 'NOT NULL', desc: 'Message body' },
        { name: 'type', type: 'message_type', constraints: "DEFAULT 'text' NOT NULL", desc: 'Text, image, audio, file' },
        { name: 'status', type: 'message_status', constraints: "DEFAULT 'sent' NOT NULL", desc: 'Sent, delivered, read' },
        { name: 'reply_to_id', type: 'UUID', constraints: 'REFERENCES messages(id) ON DELETE SET NULL', desc: 'Parent reply message' },
        { name: 'is_edited', type: 'BOOLEAN', constraints: 'DEFAULT false NOT NULL', desc: 'Edited state flag' },
        { name: 'created_at', type: 'TIMESTAMPTZ', constraints: 'DEFAULT CURRENT_TIMESTAMP', desc: 'UTC dispatch timestamp' },
        { name: 'updated_at', type: 'TIMESTAMPTZ', constraints: 'DEFAULT CURRENT_TIMESTAMP', desc: 'UTC modification timestamp' },
      ],
      indexes: [
        'idx_messages_conv_created ON messages(conversation_id, created_at DESC)',
        'idx_messages_sender ON messages(sender_id)',
      ],
    },
    audit_logs: {
      tableName: 'audit_logs',
      description: 'Immutable security and administrative action audit trail.',
      columns: [
        { name: 'id', type: 'UUID', constraints: 'PRIMARY KEY DEFAULT gen_random_uuid()', desc: 'Audit log ID' },
        { name: 'actor_id', type: 'UUID', constraints: 'REFERENCES users(id)', desc: 'Admin or system user' },
        { name: 'action', type: 'VARCHAR(100)', constraints: 'NOT NULL', desc: 'Action descriptor' },
        { name: 'target_type', type: 'VARCHAR(50)', constraints: 'NOT NULL', desc: 'Target domain' },
        { name: 'target_id', type: 'VARCHAR(100)', constraints: 'NULL', desc: 'Target entity ID' },
        { name: 'ip_address', type: 'INET', constraints: 'NULL', desc: 'Request IP' },
        { name: 'metadata', type: 'JSONB', constraints: "DEFAULT '{}'::jsonb", desc: 'Context metadata' },
        { name: 'created_at', type: 'TIMESTAMPTZ', constraints: 'DEFAULT CURRENT_TIMESTAMP', desc: 'Log timestamp' },
      ],
      indexes: [
        'idx_audit_logs_actor ON audit_logs(actor_id)',
        'idx_audit_logs_action ON audit_logs(action)',
        'idx_audit_logs_created ON audit_logs(created_at DESC)',
      ],
    },
  };

  const redisKeyDesign = [
    { keyPattern: 'arewalink:presence:{userId}', ttl: '60s', desc: 'User online status & heartbeat timestamp' },
    { keyPattern: 'arewalink:typing:{convId}:{userId}', ttl: '4s', desc: 'Ephemeral active typing indicator' },
    { keyPattern: 'arewalink:ratelimit:{ip}:{endpoint}', ttl: '60s', desc: 'Sliding window request rate limiter' },
    { keyPattern: 'arewalink:session:token:{jti}', ttl: '15m', desc: 'Active token revocation blocklist' },
  ];

  return (
    <div className="space-y-8">
      {/* Intro */}
      <div className="bg-[#161E1A] p-6 rounded-xl border border-[#24322B] flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Database className="w-5 h-5 text-[#3B82F6]" />
            PostgreSQL Schema & Redis Architecture
          </h2>
          <p className="text-xs text-[#9AAFA5] mt-1">
            Durable PostgreSQL 16+ relational schema definitions alongside ephemeral Redis cache patterns.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-[#3B82F6] bg-[#3B82F6]/10 px-3 py-1.5 rounded-lg border border-[#3B82F6]/30">
          <span>database/schema.sql & Docker Compose Configured</span>
        </div>
      </div>

      {/* Table Selector */}
      <div className="flex space-x-2 overflow-x-auto pb-2 border-b border-[#24322B]">
        {Object.keys(entities).map((tableKey) => (
          <button
            key={tableKey}
            id={`db-table-${tableKey}`}
            onClick={() => setSelectedEntity(tableKey)}
            className={`flex items-center space-x-2 px-3.5 py-2 text-xs font-semibold rounded-lg whitespace-nowrap transition-all ${
              selectedEntity === tableKey
                ? 'bg-[#0F5A38] text-white shadow'
                : 'bg-[#161E1A] text-[#9AAFA5] hover:text-white border border-[#24322B]'
            }`}
          >
            <Table className="w-3.5 h-3.5" />
            <span>{tableKey}</span>
          </button>
        ))}
      </div>

      {/* Table Schema Details */}
      {entities[selectedEntity] && (
        <div className="p-6 rounded-xl bg-[#161E1A] border border-[#24322B] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#24322B] pb-3">
            <div>
              <h3 className="text-sm font-bold text-white font-mono">
                TABLE: {entities[selectedEntity].tableName}
              </h3>
              <p className="text-xs text-[#9AAFA5] mt-0.5">
                {entities[selectedEntity].description}
              </p>
            </div>
            <span className="text-[11px] font-mono text-[#419E70] bg-[#0F5A38]/30 px-2 py-1 rounded border border-[#0F5A38]/50">
              {entities[selectedEntity].columns.length} columns defined
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#24322B] text-[#9AAFA5]">
                  <th className="py-2 font-semibold">Column Name</th>
                  <th className="py-2 font-semibold">Data Type</th>
                  <th className="py-2 font-semibold">Constraints / Default</th>
                  <th className="py-2 font-semibold">Description</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#24322B]/40 font-mono">
                {entities[selectedEntity].columns.map((col, idx) => (
                  <tr key={idx} className="hover:bg-[#0F1411]/50">
                    <td className="py-2.5 font-bold text-white">{col.name}</td>
                    <td className="py-2.5 text-[#D4AF37]">{col.type}</td>
                    <td className="py-2.5 text-[#9AAFA5]">{col.constraints}</td>
                    <td className="py-2.5 text-[#D2E8DD] font-sans">{col.desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="pt-3 border-t border-[#24322B]">
            <span className="text-xs font-semibold text-[#9AAFA5] block mb-2">Defined Indexes:</span>
            <div className="flex flex-wrap gap-2">
              {entities[selectedEntity].indexes.map((idxName, i) => (
                <code key={i} className="text-[11px] font-mono bg-[#0F1411] px-2.5 py-1 rounded text-[#419E70] border border-[#24322B]">
                  {idxName}
                </code>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Redis Key Space Design */}
      <div className="p-6 rounded-xl bg-[#161E1A] border border-[#24322B] space-y-4">
        <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-[#D4AF37]" />
          Redis State Architecture
        </h3>
        <p className="text-xs text-[#9AAFA5]">
          Ephemeral cache & realtime state keys (Strictly non-authoritative).
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {redisKeyDesign.map((rk, idx) => (
            <div key={idx} className="p-3 rounded-lg bg-[#0F1411] border border-[#24322B] space-y-1">
              <div className="flex justify-between items-center">
                <code className="text-xs font-mono font-bold text-[#D4AF37]">{rk.keyPattern}</code>
                <span className="text-[10px] font-mono text-[#419E70] bg-[#0F5A38]/30 px-1.5 py-0.5 rounded">
                  TTL: {rk.ttl}
                </span>
              </div>
              <p className="text-xs text-[#9AAFA5]">{rk.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
