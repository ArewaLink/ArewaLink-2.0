import React, { useState } from 'react';
import {
  Users,
  Search,
  UserPlus,
  UserCheck,
  Clock,
  Shield,
  ShieldAlert,
  Check,
  X,
  MoreVertical,
  Flag,
  Ban,
  Trash2,
  Sparkles,
} from 'lucide-react';
import {
  Avatar,
  Badge,
  Button,
  Input,
  useToast,
} from '../../../../packages/design-system/src/index.ts';
import { useAuth } from '../../../../src/context/AuthContext.tsx';
import { RelationshipStatus, ReportCategory } from '../../../../packages/shared-types/src/index.ts';

interface MobileContactItem {
  id: string;
  userId: string;
  fullName: string;
  handle: string;
  bio?: string;
  statusMessage?: string;
  isVerified?: boolean;
  relationshipStatus: RelationshipStatus;
  isOnline: boolean;
}

export const MobileContactsView: React.FC = () => {
  const { user } = useAuth();
  const toast = useToast();

  const [activeTab, setActiveTab] = useState<'contacts' | 'requests' | 'discover' | 'blocked'>('contacts');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedUser, setSelectedUser] = useState<MobileContactItem | null>(null);
  const [showBlockDialog, setShowBlockDialog] = useState(false);
  const [showReportDialog, setShowReportDialog] = useState(false);
  const [blockReason, setBlockReason] = useState('');
  const [reportCategory, setReportCategory] = useState<ReportCategory>(ReportCategory.SPAM);
  const [reportDetails, setReportDetails] = useState('');

  // Local state for simulator
  const [contactsList, setContactsList] = useState<MobileContactItem[]>([
    {
      id: 'rel_001',
      userId: 'a2222222-2222-4222-8222-222222222222',
      fullName: 'Abubakar Sadiq',
      handle: 'abubakar_sadiq',
      bio: 'Operations and Systems Administrator at ArewaLink.',
      statusMessage: 'Overseeing security & infrastructure',
      isVerified: true,
      relationshipStatus: RelationshipStatus.ACCEPTED,
      isOnline: true,
    },
    {
      id: 'rel_002',
      userId: 'a3333333-3333-4333-8333-333333333333',
      fullName: 'Fatima Bello',
      handle: 'fatima_bello',
      bio: 'Digital artist & product designer in Kaduna.',
      statusMessage: 'Tsara abubuwa masu kayatarwa 🎨',
      isVerified: false,
      relationshipStatus: RelationshipStatus.ACCEPTED,
      isOnline: false,
    },
  ]);

  const [incomingRequests, setIncomingRequests] = useState<MobileContactItem[]>([
    {
      id: 'rel_req_01',
      userId: 'a4444444-4444-4444-8444-444444444444',
      fullName: 'Ibrahim Danbatta',
      handle: 'ibrahim_danbatta',
      bio: 'Fintech enthusiast & trader in Kano.',
      statusMessage: 'Kasuwanci da fasaha 🚀',
      isVerified: false,
      relationshipStatus: RelationshipStatus.PENDING_INCOMING,
      isOnline: true,
    },
  ]);

  const [outgoingRequests, setOutgoingRequests] = useState<MobileContactItem[]>([
    {
      id: 'rel_req_02',
      userId: 'a5555555-5555-4555-8555-555555555555',
      fullName: 'Zainab Kabir',
      handle: 'zainab_k',
      bio: 'Medical doctor & public health advocate in Zaria.',
      statusMessage: 'Lafiya uwar jiki 🩺',
      isVerified: true,
      relationshipStatus: RelationshipStatus.PENDING_OUTGOING,
      isOnline: false,
    },
  ]);

  const [blockedUsers, setBlockedUsers] = useState<Array<{ id: string; userId: string; fullName: string; handle: string; reason?: string }>>([
    {
      id: 'blk_001',
      userId: 'a6666666-6666-4666-8666-666666666666',
      fullName: 'Spam Account',
      handle: 'unverified_promoter',
      reason: 'Unsolicited marketing broadcasts',
    },
  ]);

  const [discoverCatalog, setDiscoverCatalog] = useState<MobileContactItem[]>([
    {
      id: 'cat_001',
      userId: 'a7777777-7777-4777-8777-777777777777',
      fullName: 'Usman Garba',
      handle: 'usman_garba',
      bio: 'Agritech researcher & developer in Sokoto.',
      statusMessage: 'Noma da fasaha 🌾',
      isVerified: true,
      relationshipStatus: RelationshipStatus.NONE,
      isOnline: true,
    },
    {
      id: 'cat_002',
      userId: 'a8888888-8888-4888-8888-888888888888',
      fullName: 'Hadiza Aliyu',
      handle: 'hadiza_aliyu',
      bio: 'Community builder & educator in Maiduguri.',
      statusMessage: 'Ilmi haske ne 💡',
      isVerified: false,
      relationshipStatus: RelationshipStatus.NONE,
      isOnline: false,
    },
  ]);

  const handleSendRequest = (target: MobileContactItem) => {
    const updatedTarget = { ...target, relationshipStatus: RelationshipStatus.PENDING_OUTGOING };
    setOutgoingRequests((prev) => [updatedTarget, ...prev]);
    setDiscoverCatalog((prev) => prev.map((u) => (u.userId === target.userId ? updatedTarget : u)));
    toast.info('Request Sent', `Connection invitation sent to @${target.handle}`);
    setSelectedUser(null);
  };

  const handleAccept = (target: MobileContactItem) => {
    const accepted = { ...target, relationshipStatus: RelationshipStatus.ACCEPTED };
    setIncomingRequests((prev) => prev.filter((r) => r.userId !== target.userId));
    setContactsList((prev) => [accepted, ...prev]);
    toast.success('Connected', `@${target.handle} added to your address book.`);
    setSelectedUser(null);
  };

  const handleDecline = (target: MobileContactItem) => {
    setIncomingRequests((prev) => prev.filter((r) => r.userId !== target.userId));
    toast.info('Request Declined', `Invitation from @${target.handle} declined.`);
    setSelectedUser(null);
  };

  const handleCancel = (target: MobileContactItem) => {
    setOutgoingRequests((prev) => prev.filter((r) => r.userId !== target.userId));
    setDiscoverCatalog((prev) =>
      prev.map((u) => (u.userId === target.userId ? { ...u, relationshipStatus: RelationshipStatus.NONE } : u))
    );
    toast.info('Cancelled', `Invitation to @${target.handle} cancelled.`);
    setSelectedUser(null);
  };

  const handleRemoveContact = (target: MobileContactItem) => {
    setContactsList((prev) => prev.filter((c) => c.userId !== target.userId));
    toast.info('Contact Removed', `@${target.handle} removed from your contacts.`);
    setSelectedUser(null);
  };

  const handleBlockUser = () => {
    if (!selectedUser) return;
    setContactsList((prev) => prev.filter((c) => c.userId !== selectedUser.userId));
    setIncomingRequests((prev) => prev.filter((r) => r.userId !== selectedUser.userId));
    setOutgoingRequests((prev) => prev.filter((r) => r.userId !== selectedUser.userId));
    setDiscoverCatalog((prev) => prev.filter((u) => u.userId !== selectedUser.userId));
    setBlockedUsers((prev) => [
      {
        id: `blk_${Date.now()}`,
        userId: selectedUser.userId,
        fullName: selectedUser.fullName,
        handle: selectedUser.handle,
        reason: blockReason || undefined,
      },
      ...prev,
    ]);
    setShowBlockDialog(false);
    setSelectedUser(null);
    setBlockReason('');
    toast.error('User Blocked', `@${selectedUser.handle} has been blocked and removed.`);
  };

  const handleUnblock = (blockedId: string, handle: string) => {
    setBlockedUsers((prev) => prev.filter((b) => b.id !== blockedId));
    toast.info('User Unblocked', `@${handle} unblocked.`);
  };

  const handleReportUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;
    setShowReportDialog(false);
    setSelectedUser(null);
    setReportDetails('');
    toast.warning('Report Submitted', `Thank you. Moderation team is reviewing the report for @${selectedUser.handle}.`);
  };

  const filteredDiscover = discoverCatalog.filter(
    (u) =>
      u.handle.toLowerCase().includes(searchQuery.toLowerCase().replace('@', '')) ||
      u.fullName.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="flex flex-col h-full space-y-2 text-xs">
      {/* Sub tabs */}
      <div className="flex items-center justify-between border-b border-[#24322B] pb-2 px-1">
        <div className="flex gap-1">
          <button
            onClick={() => setActiveTab('contacts')}
            className={`px-2 py-1 rounded text-[11px] font-semibold transition-all ${
              activeTab === 'contacts'
                ? 'bg-[#0F5A38] text-white'
                : 'text-[#9AAFA5] hover:text-white'
            }`}
          >
            Contacts ({contactsList.length})
          </button>
          <button
            onClick={() => setActiveTab('requests')}
            className={`px-2 py-1 rounded text-[11px] font-semibold transition-all relative ${
              activeTab === 'requests'
                ? 'bg-[#0F5A38] text-white'
                : 'text-[#9AAFA5] hover:text-white'
            }`}
          >
            Requests
            {incomingRequests.length > 0 && (
              <span className="ml-1 px-1 py-0.2 rounded-full bg-[#D4AF37] text-black text-[9px] font-bold">
                {incomingRequests.length}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab('discover')}
            className={`px-2 py-1 rounded text-[11px] font-semibold transition-all ${
              activeTab === 'discover'
                ? 'bg-[#0F5A38] text-white'
                : 'text-[#9AAFA5] hover:text-white'
            }`}
          >
            Discover
          </button>
          <button
            onClick={() => setActiveTab('blocked')}
            className={`px-2 py-1 rounded text-[11px] font-semibold transition-all ${
              activeTab === 'blocked'
                ? 'bg-[#0F5A38] text-white'
                : 'text-[#9AAFA5] hover:text-white'
            }`}
          >
            Blocked ({blockedUsers.length})
          </button>
        </div>
      </div>

      {/* 1. CONTACTS LIST */}
      {activeTab === 'contacts' && (
        <div className="space-y-2">
          {contactsList.length === 0 ? (
            <div className="text-center py-8 space-y-2">
              <Users className="w-8 h-8 text-[#677E73] mx-auto" />
              <p className="text-[11px] text-[#9AAFA5]">No contacts yet.</p>
              <button
                onClick={() => setActiveTab('discover')}
                className="text-xs text-[#D4AF37] underline"
              >
                Discover people to connect
              </button>
            </div>
          ) : (
            contactsList.map((contact) => (
              <div
                key={contact.userId}
                onClick={() => setSelectedUser(contact)}
                className="p-2.5 rounded-lg bg-[#161E1A] border border-[#24322B] flex items-center justify-between cursor-pointer hover:bg-[#1C2722] transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <Avatar name={contact.fullName} size="sm" status={contact.isOnline ? 'online' : 'offline'} />
                  <div>
                    <div className="font-bold text-white flex items-center gap-1">
                      <span>{contact.fullName}</span>
                      {contact.isVerified && (
                        <span className="text-[9px] text-[#10B981] font-mono">✓</span>
                      )}
                    </div>
                    <div className="text-[10px] text-[#9AAFA5]">@{contact.handle}</div>
                  </div>
                </div>
                <MoreVertical className="w-3.5 h-3.5 text-[#677E73]" />
              </div>
            ))
          )}
        </div>
      )}

      {/* 2. REQUESTS TAB */}
      {activeTab === 'requests' && (
        <div className="space-y-3">
          <div>
            <span className="text-[10px] font-bold text-[#677E73] uppercase tracking-wider block mb-1">
              Incoming Invitations ({incomingRequests.length})
            </span>
            {incomingRequests.length === 0 ? (
              <p className="text-[11px] text-[#9AAFA5] italic py-1">No incoming requests.</p>
            ) : (
              incomingRequests.map((req) => (
                <div
                  key={req.userId}
                  className="p-2 rounded-lg bg-[#161E1A] border border-[#24322B] flex items-center justify-between mb-1"
                >
                  <div className="flex items-center gap-2">
                    <Avatar name={req.fullName} size="sm" />
                    <div>
                      <div className="font-bold text-white text-[11px]">{req.fullName}</div>
                      <div className="text-[10px] text-[#9AAFA5]">@{req.handle}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleAccept(req)}
                      className="p-1 rounded bg-[#0F5A38] text-white hover:bg-[#1B8A5A]"
                      title="Accept"
                    >
                      <Check className="w-3 h-3" />
                    </button>
                    <button
                      onClick={() => handleDecline(req)}
                      className="p-1 rounded bg-[#EF4444]/20 text-[#EF4444] hover:bg-[#EF4444]/40"
                      title="Decline"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="border-t border-[#24322B] pt-2">
            <span className="text-[10px] font-bold text-[#677E73] uppercase tracking-wider block mb-1">
              Sent Requests ({outgoingRequests.length})
            </span>
            {outgoingRequests.length === 0 ? (
              <p className="text-[11px] text-[#9AAFA5] italic py-1">No pending sent invitations.</p>
            ) : (
              outgoingRequests.map((req) => (
                <div
                  key={req.userId}
                  className="p-2 rounded-lg bg-[#161E1A] border border-[#24322B] flex items-center justify-between mb-1"
                >
                  <div className="flex items-center gap-2">
                    <Avatar name={req.fullName} size="sm" />
                    <div>
                      <div className="font-bold text-white text-[11px]">{req.fullName}</div>
                      <div className="text-[10px] text-[#F59E0B]">Pending @{req.handle}</div>
                    </div>
                  </div>
                  <button
                    onClick={() => handleCancel(req)}
                    className="text-[10px] text-[#EF4444] hover:underline"
                  >
                    Cancel
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* 3. DISCOVER & SEARCH TAB */}
      {activeTab === 'discover' && (
        <div className="space-y-2">
          <Input
            isSearch
            placeholder="Search @handle or name..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onClear={() => setSearchQuery('')}
            className="!h-7 !text-[11px]"
          />

          <div className="space-y-1.5">
            {filteredDiscover.map((target) => (
              <div
                key={target.userId}
                className="p-2 rounded-lg bg-[#161E1A] border border-[#24322B] flex items-center justify-between"
              >
                <div
                  className="flex items-center gap-2 cursor-pointer flex-1"
                  onClick={() => setSelectedUser(target)}
                >
                  <Avatar name={target.fullName} size="sm" />
                  <div className="truncate">
                    <div className="font-bold text-white text-[11px] truncate">{target.fullName}</div>
                    <div className="text-[10px] text-[#9AAFA5]">@{target.handle}</div>
                  </div>
                </div>

                {target.relationshipStatus === RelationshipStatus.ACCEPTED ? (
                  <Badge variant="success" size="sm">Connected</Badge>
                ) : target.relationshipStatus === RelationshipStatus.PENDING_OUTGOING ? (
                  <Badge variant="warning" size="sm">Sent</Badge>
                ) : (
                  <button
                    onClick={() => handleSendRequest(target)}
                    className="px-2 py-1 rounded bg-[#0F5A38] text-white text-[10px] font-semibold hover:bg-[#1B8A5A]"
                  >
                    Connect
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. BLOCKED TAB */}
      {activeTab === 'blocked' && (
        <div className="space-y-2">
          {blockedUsers.length === 0 ? (
            <div className="text-center py-8 space-y-1">
              <Shield className="w-8 h-8 text-[#10B981] mx-auto" />
              <p className="text-[11px] text-[#9AAFA5]">No blocked accounts.</p>
            </div>
          ) : (
            blockedUsers.map((b) => (
              <div
                key={b.id}
                className="p-2 rounded-lg bg-[#161E1A] border border-[#24322B] flex items-center justify-between"
              >
                <div>
                  <div className="font-bold text-white text-[11px]">{b.fullName}</div>
                  <div className="text-[10px] text-[#9AAFA5]">@{b.handle}</div>
                  {b.reason && <div className="text-[9px] text-[#EF4444]">{b.reason}</div>}
                </div>
                <button
                  onClick={() => handleUnblock(b.id, b.handle)}
                  className="px-2 py-1 rounded border border-[#24322B] text-[10px] text-white hover:bg-[#24322B]"
                >
                  Unblock
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* Profile Detail Modal Overlay */}
      {selectedUser && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-2">
          <div className="w-full max-w-sm bg-[#161E1A] border border-[#24322B] rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-[#24322B]">
              <div className="flex items-center gap-2">
                <Avatar name={selectedUser.fullName} size="md" status={selectedUser.isOnline ? 'online' : 'offline'} />
                <div>
                  <div className="font-bold text-white text-sm">{selectedUser.fullName}</div>
                  <div className="text-xs text-[#D4AF37]">@{selectedUser.handle}</div>
                </div>
              </div>
              <button
                onClick={() => setSelectedUser(null)}
                className="p-1 rounded text-[#9AAFA5] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {selectedUser.bio && (
              <div>
                <span className="text-[9px] font-bold text-[#677E73] uppercase block">About</span>
                <p className="text-xs text-white mt-0.5">{selectedUser.bio}</p>
              </div>
            )}

            {selectedUser.statusMessage && (
              <div>
                <span className="text-[9px] font-bold text-[#677E73] uppercase block">Status</span>
                <p className="text-xs text-[#9AAFA5] italic mt-0.5">"{selectedUser.statusMessage}"</p>
              </div>
            )}

            {/* Contextual Action Button */}
            <div className="pt-2 border-t border-[#24322B] space-y-2">
              {selectedUser.relationshipStatus === RelationshipStatus.NONE && (
                <Button
                  variant="primary"
                  size="sm"
                  fullWidth
                  leftIcon={<UserPlus className="w-3.5 h-3.5" />}
                  onClick={() => handleSendRequest(selectedUser)}
                >
                  Add Contact / Connect
                </Button>
              )}

              {selectedUser.relationshipStatus === RelationshipStatus.PENDING_INCOMING && (
                <div className="flex gap-2">
                  <Button
                    variant="primary"
                    size="sm"
                    fullWidth
                    leftIcon={<Check className="w-3.5 h-3.5" />}
                    onClick={() => handleAccept(selectedUser)}
                  >
                    Accept
                  </Button>
                  <Button
                    variant="destructive"
                    size="sm"
                    fullWidth
                    leftIcon={<X className="w-3.5 h-3.5" />}
                    onClick={() => handleDecline(selectedUser)}
                  >
                    Decline
                  </Button>
                </div>
              )}

              {selectedUser.relationshipStatus === RelationshipStatus.PENDING_OUTGOING && (
                <Button
                  variant="secondary"
                  size="sm"
                  fullWidth
                  leftIcon={<Clock className="w-3.5 h-3.5" />}
                  onClick={() => handleCancel(selectedUser)}
                >
                  Cancel Pending Request
                </Button>
              )}

              {selectedUser.relationshipStatus === RelationshipStatus.ACCEPTED && (
                <div className="flex gap-2">
                  <Button
                    variant="primary"
                    size="sm"
                    fullWidth
                    onClick={() => {
                      toast.info('Messaging Ready in Step 06', 'Conversation engine connects in Step 06.');
                      setSelectedUser(null);
                    }}
                  >
                    Message (Step 06)
                  </Button>
                  <Button
                    variant="destructive"
                    size="sm"
                    leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                    onClick={() => handleRemoveContact(selectedUser)}
                  >
                    Remove
                  </Button>
                </div>
              )}

              <div className="flex items-center justify-between pt-1 text-[10px]">
                <button
                  onClick={() => setShowBlockDialog(true)}
                  className="text-[#EF4444] hover:underline flex items-center gap-1"
                >
                  <Ban className="w-3 h-3" />
                  Block User
                </button>
                <button
                  onClick={() => setShowReportDialog(true)}
                  className="text-[#D4AF37] hover:underline flex items-center gap-1"
                >
                  <Flag className="w-3 h-3" />
                  Report User
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Block Dialog */}
      {showBlockDialog && selectedUser && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3">
          <div className="w-full max-w-xs bg-[#161E1A] border border-[#24322B] rounded-xl p-4 space-y-3">
            <h4 className="font-bold text-white text-sm flex items-center gap-1.5 text-[#EF4444]">
              <Ban className="w-4 h-4" />
              Block @{selectedUser.handle}?
            </h4>
            <p className="text-[11px] text-[#9AAFA5]">
              This will immediately sever connection relations and shield your discovery profile from this user.
            </p>
            <Input
              placeholder="Reason (optional)"
              value={blockReason}
              onChange={(e) => setBlockReason(e.target.value)}
              className="!text-xs"
            />
            <div className="flex gap-2 pt-1">
              <Button variant="secondary" size="sm" fullWidth onClick={() => setShowBlockDialog(false)}>
                Cancel
              </Button>
              <Button variant="destructive" size="sm" fullWidth onClick={handleBlockUser}>
                Confirm Block
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Report Dialog */}
      {showReportDialog && selectedUser && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3">
          <form
            onSubmit={handleReportUser}
            className="w-full max-w-xs bg-[#161E1A] border border-[#24322B] rounded-xl p-4 space-y-3"
          >
            <h4 className="font-bold text-white text-sm flex items-center gap-1.5 text-[#D4AF37]">
              <Flag className="w-4 h-4" />
              Report @{selectedUser.handle}
            </h4>
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-[#677E73]">Violation Category</label>
              <select
                value={reportCategory}
                onChange={(e) => setReportCategory(e.target.value as ReportCategory)}
                className="w-full bg-[#0F1411] border border-[#24322B] rounded p-1 text-xs text-white"
              >
                <option value={ReportCategory.SPAM}>Spam or Promotion</option>
                <option value={ReportCategory.HARASSMENT}>Harassment or Abuse</option>
                <option value={ReportCategory.INAPPROPRIATE_CONTENT}>Inappropriate Content</option>
                <option value={ReportCategory.IMPERSONATION}>Impersonation</option>
                <option value={ReportCategory.SUSPICIOUS_ACTIVITY}>Suspicious Activity</option>
                <option value={ReportCategory.OTHER}>Other</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-[#677E73]">Details (optional)</label>
              <Input
                placeholder="Explain what happened..."
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                className="!text-xs"
              />
            </div>
            <div className="flex gap-2 pt-1">
              <Button variant="secondary" size="sm" fullWidth type="button" onClick={() => setShowReportDialog(false)}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" fullWidth type="submit">
                Submit Report
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
