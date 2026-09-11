import React, { useState, useEffect } from 'react';
import {
  Users,
  Search,
  UserPlus,
  UserCheck,
  Clock,
  ShieldAlert,
  ShieldCheck,
  MoreVertical,
  Check,
  X,
  Trash2,
  Ban,
  Flag,
  Phone,
  MessageSquare,
  Sparkles,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';
import {
  Button,
  Input,
  Avatar,
  Badge,
  ListItem,
  Card,
  Divider,
  EmptyState,
  PresenceIndicator,
} from '../../../../packages/design-system/src/index.ts';
import { useAuth } from '../../../../src/context/AuthContext.tsx';
import { BrowserContactsController as ContactsController } from '../../../../src/lib/browserApi.ts';
import {
  ContactSummary,
  DiscoverableUser,
  RelationshipStatus,
  ReportCategory,
  UserBlockRecord,
  ApiErrorEnvelope,
} from '../../../../packages/shared-types/src/index.ts';

type ContactsSubTab = 'contacts' | 'requests' | 'discover' | 'blocked';

export const WebContactsView: React.FC = () => {
  const { user, tokens } = useAuth();
  const [activeSubTab, setActiveSubTab] = useState<ContactsSubTab>('contacts');
  const [contacts, setContacts] = useState<ContactSummary[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<ContactSummary[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<ContactSummary[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<UserBlockRecord[]>([]);

  // Discovery / Search State
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<DiscoverableUser[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Modals & Active Targets
  const [selectedUser, setSelectedUser] = useState<DiscoverableUser | ContactSummary | null>(null);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showBlockModal, setShowBlockModal] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [targetForAction, setTargetForAction] = useState<{
    userId: string;
    fullName: string;
    handle: string;
  } | null>(null);

  // Form states
  const [blockReason, setBlockReason] = useState('');
  const [reportCategory, setReportCategory] = useState<ReportCategory>(ReportCategory.SPAM);
  const [reportExplanation, setReportExplanation] = useState('');
  const [feedbackMessage, setFeedbackMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const controller = new ContactsController();
  const authHeader = tokens?.accessToken ? `Bearer ${tokens.accessToken}` : undefined;

  const loadAllData = async () => {
    if (!authHeader) return;

    // Load Contacts
    const contactsRes = await controller.getContacts(authHeader);
    if (contactsRes.success && contactsRes.data) {
      setContacts(contactsRes.data);
    }

    // Load Pending Requests
    const requestsRes = await controller.getPendingRequests(authHeader);
    if (requestsRes.success && requestsRes.data) {
      setIncomingRequests(requestsRes.data.incoming);
      setOutgoingRequests(requestsRes.data.outgoing);
    }

    // Load Blocked Users
    const blockedRes = await controller.getBlockedUsers(authHeader);
    if (blockedRes.success && blockedRes.data) {
      setBlockedUsers(blockedRes.data);
    }
  };

  useEffect(() => {
    loadAllData();
  }, [authHeader, user?.userId]);

  // Handle Search
  useEffect(() => {
    const handleSearch = async () => {
      if (!searchQuery.trim()) {
        setSearchResults([]);
        setSearchError(null);
        return;
      }

      setIsSearching(true);
      setSearchError(null);
      try {
        const res = await controller.searchUsers(authHeader, searchQuery.trim());
        if (res.success) {
          setSearchResults(res.data.users);
        } else {
          setSearchError((res as ApiErrorEnvelope).error.message);
        }
      } catch (err: any) {
        setSearchError(err.message || 'Search request failed');
      } finally {
        setIsSearching(false);
      }
    };

    const debounceTimer = setTimeout(handleSearch, 250);
    return () => clearTimeout(debounceTimer);
  }, [searchQuery, authHeader]);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setFeedbackMessage({ type, text });
    setTimeout(() => setFeedbackMessage(null), 4000);
  };

  // Actions
  const handleSendRequest = async (targetUserId: string) => {
    const res = await controller.sendRequest(authHeader, { targetUserId });
    if (res.success) {
      showToast('Connection request sent successfully!');
      loadAllData();
      if (searchQuery) {
        const updated = await controller.searchUsers(authHeader, searchQuery);
        if (updated.success) setSearchResults(updated.data.users);
      }
      if (selectedUser && selectedUser.userId === targetUserId) {
        setSelectedUser({ ...selectedUser, relationshipStatus: RelationshipStatus.PENDING_OUTGOING });
      }
    } else {
      showToast((res as ApiErrorEnvelope).error.message, 'error');
    }
  };

  const handleAcceptRequest = async (relationshipId: string) => {
    const res = await controller.acceptRequest(authHeader, relationshipId);
    if (res.success) {
      showToast('Connection request accepted!');
      loadAllData();
      setShowProfileModal(false);
    } else {
      showToast((res as ApiErrorEnvelope).error.message, 'error');
    }
  };

  const handleDeclineRequest = async (relationshipId: string) => {
    const res = await controller.declineRequest(authHeader, relationshipId);
    if (res.success) {
      showToast('Connection request declined.');
      loadAllData();
      setShowProfileModal(false);
    } else {
      showToast((res as ApiErrorEnvelope).error.message, 'error');
    }
  };

  const handleCancelRequest = async (relationshipId: string) => {
    const res = await controller.cancelRequest(authHeader, relationshipId);
    if (res.success) {
      showToast('Connection request cancelled.');
      loadAllData();
      setShowProfileModal(false);
    } else {
      showToast((res as ApiErrorEnvelope).error.message, 'error');
    }
  };

  const handleRemoveContact = async (targetUserId: string) => {
    const res = await controller.removeContact(authHeader, targetUserId);
    if (res.success) {
      showToast('Contact removed from your address book.');
      loadAllData();
      setShowProfileModal(false);
    } else {
      showToast((res as ApiErrorEnvelope).error.message, 'error');
    }
  };

  const handleBlockUser = async () => {
    if (!targetForAction) return;
    const res = await controller.blockUser(authHeader, {
      targetUserId: targetForAction.userId,
      reason: blockReason.trim() || undefined,
    });

    if (res.success) {
      showToast(`User @${targetForAction.handle} has been blocked.`);
      setShowBlockModal(false);
      setShowProfileModal(false);
      setBlockReason('');
      setTargetForAction(null);
      loadAllData();
    } else {
      showToast((res as ApiErrorEnvelope).error.message, 'error');
    }
  };

  const handleUnblockUser = async (targetUserId: string) => {
    const res = await controller.unblockUser(authHeader, targetUserId);
    if (res.success) {
      showToast('User has been unblocked.');
      loadAllData();
      setShowProfileModal(false);
    } else {
      showToast((res as ApiErrorEnvelope).error.message, 'error');
    }
  };

  const handleReportUser = async () => {
    if (!targetForAction) return;
    const res = await controller.reportUser(authHeader, {
      reportedUserId: targetForAction.userId,
      category: reportCategory,
      explanation: reportExplanation.trim() || undefined,
    });

    if (res.success) {
      showToast('Report submitted. Our moderation team will review this case shortly.');
      setShowReportModal(false);
      setReportExplanation('');
      setTargetForAction(null);
    } else {
      showToast((res as ApiErrorEnvelope).error.message, 'error');
    }
  };

  const openProfilePreview = async (targetUserId: string) => {
    const res = await controller.getUserProfile(authHeader, targetUserId);
    if (res.success) {
      setSelectedUser(res.data);
      setShowProfileModal(true);
    } else {
      showToast((res as ApiErrorEnvelope).error.message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Toast Feedback */}
      {feedbackMessage && (
        <div
          className={`p-3 rounded-xl border flex items-center justify-between text-xs font-medium animate-fadeIn ${
            feedbackMessage.type === 'success'
              ? 'bg-[#0F5A38]/20 border-[#0F5A38] text-[#D2E8DD]'
              : 'bg-red-900/20 border-red-800 text-red-200'
          }`}
        >
          <span>{feedbackMessage.text}</span>
          <button onClick={() => setFeedbackMessage(null)} className="text-[#9AAFA5] hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Subtabs Bar */}
      <div className="flex flex-wrap gap-2 pb-2 border-b border-[#24322B]">
        <button
          onClick={() => setActiveSubTab('contacts')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
            activeSubTab === 'contacts'
              ? 'bg-[#0F5A38] text-white shadow-sm'
              : 'bg-[#161E1A] text-[#9AAFA5] hover:text-white border border-[#24322B]'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>All Contacts ({contacts.length})</span>
        </button>

        <button
          onClick={() => setActiveSubTab('requests')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
            activeSubTab === 'requests'
              ? 'bg-[#0F5A38] text-white shadow-sm'
              : 'bg-[#161E1A] text-[#9AAFA5] hover:text-white border border-[#24322B]'
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          <span>
            Requests
            {incomingRequests.length > 0 && (
              <span className="ml-1 px-1.5 py-0.5 bg-[#D4AF37] text-black font-extrabold text-[10px] rounded-full">
                {incomingRequests.length}
              </span>
            )}
          </span>
        </button>

        <button
          onClick={() => setActiveSubTab('discover')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
            activeSubTab === 'discover'
              ? 'bg-[#0F5A38] text-white shadow-sm'
              : 'bg-[#161E1A] text-[#9AAFA5] hover:text-white border border-[#24322B]'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
          <span>Discover & Search</span>
        </button>

        <button
          onClick={() => setActiveSubTab('blocked')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
            activeSubTab === 'blocked'
              ? 'bg-[#0F5A38] text-white shadow-sm'
              : 'bg-[#161E1A] text-[#9AAFA5] hover:text-white border border-[#24322B]'
          }`}
        >
          <Ban className="w-3.5 h-3.5" />
          <span>Blocked Users ({blockedUsers.length})</span>
        </button>
      </div>

      {/* 1. ALL CONTACTS TAB */}
      {activeSubTab === 'contacts' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#9AAFA5] uppercase tracking-wider">
              My Address Book ({contacts.length})
            </span>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<UserPlus className="w-3.5 h-3.5" />}
              onClick={() => setActiveSubTab('discover')}
            >
              Find New Users
            </Button>
          </div>

          {contacts.length === 0 ? (
            <EmptyState
              icon={<Users className="w-8 h-8 text-[#0F5A38]" />}
              title="No Contacts Yet"
              description="Discover northern creators, leaders, and peers across ArewaLink by searching their username or handle."
              action={
                <Button variant="primary" size="sm" onClick={() => setActiveSubTab('discover')}>
                  Explore User Directory
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {contacts.map((contact) => (
                <div
                  key={contact.id}
                  className="p-4 rounded-xl bg-[#161E1A] border border-[#24322B] hover:border-[#0F5A38]/50 transition-all flex items-center justify-between"
                >
                  <div
                    className="flex items-center gap-3 cursor-pointer flex-1 min-w-0"
                    onClick={() => openProfilePreview(contact.userId)}
                  >
                    <Avatar name={contact.fullName} size="md" status="online" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-bold text-white truncate">{contact.fullName}</span>
                        {contact.isVerified && <ShieldCheck className="w-3.5 h-3.5 text-[#10B981] shrink-0" />}
                      </div>
                      <div className="text-xs text-[#9AAFA5] truncate">@{contact.handle}</div>
                      {contact.statusMessage && (
                        <div className="text-[11px] text-[#677E73] truncate mt-0.5">
                          "{contact.statusMessage}"
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0 ml-2">
                    <button
                      onClick={() => openProfilePreview(contact.userId)}
                      className="p-2 text-[#9AAFA5] hover:text-white hover:bg-[#24322B] rounded-lg transition-colors cursor-pointer"
                      title="View Profile"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => {
                        setTargetForAction({
                          userId: contact.userId,
                          fullName: contact.fullName,
                          handle: contact.handle,
                        });
                        setShowBlockModal(true);
                      }}
                      className="p-2 text-[#9AAFA5] hover:text-red-400 hover:bg-red-900/20 rounded-lg transition-colors cursor-pointer"
                      title="Block User"
                    >
                      <Ban className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 2. REQUESTS TAB */}
      {activeSubTab === 'requests' && (
        <div className="space-y-6">
          {/* Incoming */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#D4AF37]" />
              Incoming Connection Requests ({incomingRequests.length})
            </h3>
            {incomingRequests.length === 0 ? (
              <p className="text-xs text-[#9AAFA5] italic p-3 bg-[#161E1A] rounded-lg border border-[#24322B]">
                No pending requests waiting for your approval.
              </p>
            ) : (
              <div className="space-y-2">
                {incomingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="p-3.5 rounded-xl bg-[#161E1A] border border-[#24322B] flex items-center justify-between gap-3"
                  >
                    <div
                      className="flex items-center gap-3 cursor-pointer flex-1"
                      onClick={() => openProfilePreview(req.userId)}
                    >
                      <Avatar name={req.fullName} size="md" />
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-bold text-white">{req.fullName}</span>
                          {req.isVerified && <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" />}
                        </div>
                        <span className="text-xs text-[#9AAFA5]">@{req.handle}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        variant="primary"
                        size="sm"
                        leftIcon={<Check className="w-3.5 h-3.5" />}
                        onClick={() => handleAcceptRequest(req.id)}
                      >
                        Accept
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        leftIcon={<X className="w-3.5 h-3.5" />}
                        onClick={() => handleDeclineRequest(req.id)}
                      >
                        Decline
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <Divider />

          {/* Outgoing */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#677E73]" />
              Sent Invitations ({outgoingRequests.length})
            </h3>
            {outgoingRequests.length === 0 ? (
              <p className="text-xs text-[#9AAFA5] italic p-3 bg-[#161E1A] rounded-lg border border-[#24322B]">
                You have no outgoing pending invitations.
              </p>
            ) : (
              <div className="space-y-2">
                {outgoingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="p-3.5 rounded-xl bg-[#161E1A] border border-[#24322B] flex items-center justify-between gap-3"
                  >
                    <div
                      className="flex items-center gap-3 cursor-pointer flex-1"
                      onClick={() => openProfilePreview(req.userId)}
                    >
                      <Avatar name={req.fullName} size="md" />
                      <div>
                        <div className="text-sm font-bold text-white">{req.fullName}</div>
                        <span className="text-xs text-[#9AAFA5]">@{req.handle}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Badge variant="warning" size="sm">
                        Pending
                      </Badge>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleCancelRequest(req.id)}
                        className="text-red-400 hover:text-red-300"
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. DISCOVER & SEARCH TAB */}
      {activeSubTab === 'discover' && (
        <div className="space-y-4">
          <div className="bg-[#161E1A] p-4 rounded-xl border border-[#24322B] space-y-3">
            <div className="text-xs font-bold text-white flex items-center gap-2">
              <Search className="w-4 h-4 text-[#D4AF37]" />
              Search & Discover Users
            </div>
            <Input
              placeholder="Search by @handle, full name, or phone number..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              fullWidth
              autoFocus
            />
            <div className="text-[11px] text-[#9AAFA5] flex items-center gap-2">
              <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" />
              <span>
                Search respects privacy settings. Phone numbers are shielded unless permitted.
              </span>
            </div>
          </div>

          {isSearching && (
            <div className="p-8 text-center text-xs text-[#9AAFA5] animate-pulse">
              Searching directory...
            </div>
          )}

          {searchError && (
            <div className="p-4 rounded-xl bg-red-900/20 border border-red-800 text-red-200 text-xs">
              {searchError}
            </div>
          )}

          {!isSearching && searchQuery && searchResults.length === 0 && (
            <EmptyState
              icon={<Search className="w-6 h-6 text-[#9AAFA5]" />}
              title="No Users Found"
              description={`We couldn't find any discoverable users matching "${searchQuery}". Check the spelling or handle.`}
            />
          )}

          {!isSearching && searchResults.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {searchResults.map((userResult) => (
                <div
                  key={userResult.userId}
                  className="p-4 rounded-xl bg-[#161E1A] border border-[#24322B] hover:border-[#0F5A38]/50 transition-all flex flex-col justify-between gap-3"
                >
                  <div
                    className="flex items-start gap-3 cursor-pointer"
                    onClick={() => openProfilePreview(userResult.userId)}
                  >
                    <Avatar name={userResult.fullName} size="md" status="online" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-bold text-white truncate">
                          {userResult.fullName}
                        </span>
                        {userResult.isVerified && (
                          <ShieldCheck className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                        )}
                      </div>
                      <div className="text-xs text-[#9AAFA5]">@{userResult.handle}</div>
                      {userResult.bio && (
                        <p className="text-xs text-[#677E73] line-clamp-2 mt-1">{userResult.bio}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[#24322B] text-xs">
                    <div>
                      {userResult.relationshipStatus === RelationshipStatus.ACCEPTED && (
                        <Badge variant="success" size="sm">
                          In Contacts
                        </Badge>
                      )}
                      {userResult.relationshipStatus === RelationshipStatus.PENDING_OUTGOING && (
                        <Badge variant="warning" size="sm">
                          Request Sent
                        </Badge>
                      )}
                      {userResult.relationshipStatus === RelationshipStatus.PENDING_INCOMING && (
                        <Badge variant="primary" size="sm">
                          Requested You
                        </Badge>
                      )}
                      {userResult.relationshipStatus === RelationshipStatus.BLOCKED && (
                        <Badge variant="destructive" size="sm">
                          Blocked
                        </Badge>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {userResult.relationshipStatus === RelationshipStatus.NONE && (
                        <Button
                          variant="primary"
                          size="sm"
                          leftIcon={<UserPlus className="w-3.5 h-3.5" />}
                          onClick={() => handleSendRequest(userResult.userId)}
                        >
                          Connect
                        </Button>
                      )}
                      {userResult.relationshipStatus === RelationshipStatus.PENDING_INCOMING && (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => setActiveSubTab('requests')}
                        >
                          Respond
                        </Button>
                      )}
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => openProfilePreview(userResult.userId)}
                      >
                        Profile
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4. BLOCKED USERS TAB */}
      {activeSubTab === 'blocked' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#9AAFA5] uppercase tracking-wider">
              Blocked Accounts ({blockedUsers.length})
            </span>
          </div>

          {blockedUsers.length === 0 ? (
            <EmptyState
              icon={<ShieldCheck className="w-8 h-8 text-[#10B981]" />}
              title="No Blocked Users"
              description="You have not blocked any users. Blocked users cannot discover your profile, message you, or see your activity."
            />
          ) : (
            <div className="space-y-2">
              {blockedUsers.map((blk) => (
                <div
                  key={blk.id}
                  className="p-3.5 rounded-xl bg-[#161E1A] border border-[#24322B] flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    <Avatar name={blk.blockedUser?.fullName || 'Blocked User'} size="md" />
                    <div>
                      <div className="text-sm font-bold text-white">
                        {blk.blockedUser?.fullName || 'User'}
                      </div>
                      <div className="text-xs text-[#9AAFA5]">
                        @{blk.blockedUser?.handle || 'unknown'}
                      </div>
                      {blk.reason && (
                        <div className="text-[11px] text-red-400 mt-0.5">Reason: {blk.reason}</div>
                      )}
                    </div>
                  </div>

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleUnblockUser(blk.blockedId)}
                  >
                    Unblock
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* PROFILE PREVIEW MODAL */}
      {showProfileModal && selectedUser && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#161E1A] border border-[#24322B] rounded-2xl max-w-md w-full p-6 space-y-5 shadow-2xl animate-scaleUp">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <Avatar name={selectedUser.fullName} size="lg" status="online" />
                <div>
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-lg font-bold text-white">{selectedUser.fullName}</h3>
                    {selectedUser.isVerified && (
                      <ShieldCheck className="w-4 h-4 text-[#10B981]" />
                    )}
                  </div>
                  <p className="text-xs text-[#9AAFA5]">@{selectedUser.handle}</p>
                </div>
              </div>
              <button
                onClick={() => setShowProfileModal(false)}
                className="text-[#9AAFA5] hover:text-white p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 bg-[#0F1411] p-4 rounded-xl border border-[#24322B] text-xs">
              {selectedUser.bio && (
                <div>
                  <span className="text-[#677E73] font-bold uppercase tracking-wider text-[10px]">
                    Bio
                  </span>
                  <p className="text-[#D2E8DD] mt-0.5">{selectedUser.bio}</p>
                </div>
              )}

              {selectedUser.statusMessage && (
                <div>
                  <span className="text-[#677E73] font-bold uppercase tracking-wider text-[10px]">
                    Status
                  </span>
                  <p className="text-[#D2E8DD] mt-0.5">"{selectedUser.statusMessage}"</p>
                </div>
              )}

              {selectedUser.phoneNumber && (
                <div>
                  <span className="text-[#677E73] font-bold uppercase tracking-wider text-[10px]">
                    Phone (Visible)
                  </span>
                  <p className="text-[#D2E8DD] font-mono mt-0.5">{selectedUser.phoneNumber}</p>
                </div>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-[#24322B]">
                <span className="text-[#677E73]">Relationship Status:</span>
                <Badge
                  variant={
                    selectedUser.relationshipStatus === RelationshipStatus.ACCEPTED
                      ? 'success'
                      : selectedUser.relationshipStatus === RelationshipStatus.PENDING_OUTGOING
                      ? 'warning'
                      : selectedUser.relationshipStatus === RelationshipStatus.BLOCKED
                      ? 'destructive'
                      : 'neutral'
                  }
                  size="sm"
                >
                  {selectedUser.relationshipStatus.toUpperCase()}
                </Badge>
              </div>
            </div>

            {/* Contextual Actions */}
            <div className="space-y-2 pt-2 border-t border-[#24322B]">
              {selectedUser.relationshipStatus === RelationshipStatus.NONE && (
                <Button
                  variant="primary"
                  size="md"
                  fullWidth
                  leftIcon={<UserPlus className="w-4 h-4" />}
                  onClick={() => handleSendRequest(selectedUser.userId)}
                >
                  Add Contact / Connect
                </Button>
              )}

              {selectedUser.relationshipStatus === RelationshipStatus.ACCEPTED && (
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    variant="primary"
                    size="md"
                    leftIcon={<MessageSquare className="w-4 h-4" />}
                    onClick={() => {
                      showToast('Conversations engine will connect to this contact in Step 06.');
                    }}
                  >
                    Send Message
                  </Button>
                  <Button
                    variant="secondary"
                    size="md"
                    leftIcon={<Trash2 className="w-4 h-4 text-red-400" />}
                    onClick={() => handleRemoveContact(selectedUser.userId)}
                  >
                    Remove Contact
                  </Button>
                </div>
              )}

              <div className="flex gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  fullWidth
                  leftIcon={<Ban className="w-3.5 h-3.5 text-red-400" />}
                  onClick={() => {
                    setTargetForAction({
                      userId: selectedUser.userId,
                      fullName: selectedUser.fullName,
                      handle: selectedUser.handle,
                    });
                    setShowBlockModal(true);
                  }}
                  className="text-red-400 hover:bg-red-900/20"
                >
                  Block User
                </Button>

                <Button
                  variant="ghost"
                  size="sm"
                  fullWidth
                  leftIcon={<Flag className="w-3.5 h-3.5 text-[#D4AF37]" />}
                  onClick={() => {
                    setTargetForAction({
                      userId: selectedUser.userId,
                      fullName: selectedUser.fullName,
                      handle: selectedUser.handle,
                    });
                    setShowReportModal(true);
                  }}
                  className="text-[#D4AF37] hover:bg-[#D4AF37]/10"
                >
                  Report User
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* BLOCK CONFIRMATION MODAL */}
      {showBlockModal && targetForAction && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#161E1A] border border-red-900/50 rounded-2xl max-w-sm w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-2 text-red-400 font-bold text-sm">
              <Ban className="w-5 h-5" />
              <span>Block @{targetForAction.handle}?</span>
            </div>

            <p className="text-xs text-[#9AAFA5] leading-relaxed">
              Blocking will immediately sever your contact relationship. This user will not be able to find your profile, see your online status, or send you messages or connection requests.
            </p>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[#677E73] uppercase">
                Optional Reason
              </label>
              <Input
                placeholder="e.g. Inappropriate behavior, spam..."
                value={blockReason}
                onChange={(e) => setBlockReason(e.target.value)}
                fullWidth
              />
            </div>

            <div className="flex gap-2 pt-2">
              <Button
                variant="destructive"
                size="md"
                fullWidth
                onClick={handleBlockUser}
              >
                Confirm Block
              </Button>
              <Button
                variant="secondary"
                size="md"
                fullWidth
                onClick={() => {
                  setShowBlockModal(false);
                  setTargetForAction(null);
                }}
              >
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* REPORT USER MODAL */}
      {showReportModal && targetForAction && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#161E1A] border border-[#24322B] rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-white font-bold text-sm">
                <Flag className="w-4 h-4 text-[#D4AF37]" />
                <span>Report @{targetForAction.handle}</span>
              </div>
              <button
                onClick={() => setShowReportModal(false)}
                className="text-[#9AAFA5] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#9AAFA5]">
              Reports are treated with strict confidentiality and reviewed by ArewaLink community safety moderators.
            </p>

            <div className="space-y-3 text-xs">
              <div>
                <label className="text-[11px] font-bold text-[#677E73] uppercase block mb-1">
                  Report Category
                </label>
                <select
                  value={reportCategory}
                  onChange={(e) => setReportCategory(e.target.value as ReportCategory)}
                  className="w-full p-2.5 rounded-lg bg-[#0F1411] border border-[#24322B] text-white text-xs outline-none focus:border-[#0F5A38]"
                >
                  <option value={ReportCategory.SPAM}>Spam or Commercial Solicitation</option>
                  <option value={ReportCategory.HARASSMENT}>Harassment or Bullying</option>
                  <option value={ReportCategory.INAPPROPRIATE_CONTENT}>Inappropriate Content</option>
                  <option value={ReportCategory.IMPERSONATION}>Impersonation or Fake Account</option>
                  <option value={ReportCategory.SUSPICIOUS_ACTIVITY}>Suspicious Financial Activity</option>
                  <option value={ReportCategory.OTHER}>Other Community Guideline Violation</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] font-bold text-[#677E73] uppercase block mb-1">
                  Additional Details
                </label>
                <textarea
                  rows={3}
                  placeholder="Provide any relevant context to assist our moderation review..."
                  value={reportExplanation}
                  onChange={(e) => setReportExplanation(e.target.value)}
                  className="w-full p-2.5 rounded-lg bg-[#0F1411] border border-[#24322B] text-white text-xs outline-none focus:border-[#0F5A38]"
                />
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <Button
                variant="primary"
                size="md"
                fullWidth
                onClick={handleReportUser}
              >
                Submit Report
              </Button>
              <Button
                variant="secondary"
                size="md"
                fullWidth
                onClick={() => {
                  setShowReportModal(false);
                  setTargetForAction(null);
                }}
              >
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
