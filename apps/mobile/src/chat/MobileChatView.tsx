import React, { useState, useEffect, useRef } from 'react';
import {
  MessageSquare,
  Search,
  Send,
  ArrowLeft,
  Phone,
  Video,
  MoreVertical,
  Check,
  CheckCheck,
  Clock,
  Paperclip,
  Plus,
  UserPlus,
  Shield,
  Smile,
  FileText,
  Download,
  Loader2,
  X,
  Users,
  Info,
  Lock,
  MapPin,
  Pin,
  Bookmark,
  Trash2,
} from 'lucide-react';
import {
  Avatar,
  Badge,
  PresenceIndicator,
  Button,
} from '../../../../packages/design-system/src/index.ts';
import { useAuth } from '../../../../src/context/AuthContext.tsx';
import {
  ConversationSummaryItem,
  Conversation,
  ConversationType,
  ConversationMemberRole,
  Message,
  MessageType,
  MessageStatus,
  PresenceStatus,
  MediaCategory,
  CallSession,
  CallType,
  LiveLocationSession,
} from '../../../../packages/shared-types/src/index.ts';
import { ConversationsModule } from '../../../api/src/modules/conversations/conversations.module.ts';
import { MessagesModule } from '../../../api/src/modules/messages/messages.module.ts';
import { ContactsModule } from '../../../api/src/modules/contacts/contacts.module.ts';
import { MediaModule } from '../../../api/src/modules/media/media.module.ts';
import { RealtimeService } from '../../../api/src/modules/realtime/realtime.service.ts';
import { CallsService } from '../../../api/src/modules/calls/calls.service.ts';
import { CreateGroupModal } from '../../../web/src/chat/CreateGroupModal.tsx';
import { GroupInfoModal } from '../../../web/src/chat/GroupInfoModal.tsx';
import { MobileActiveCallScreen } from '../calls/MobileActiveCallScreen.tsx';
import { LocationModule } from '../../../api/src/modules/location/location.module.ts';

export const MobileChatView: React.FC = () => {
  const { user, tokens } = useAuth();
  const token = tokens?.accessToken;
  const [conversations, setConversations] = useState<ConversationSummaryItem[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [activeConv, setActiveConv] = useState<ConversationSummaryItem | null>(null);
  const [activeConvDetail, setActiveConvDetail] = useState<Conversation | null>(null);
  const [disappearingDuration, setDisappearingDuration] = useState<DisappearingMessageDuration>(DisappearingMessageDuration.OFF);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isNewChatOpen, setIsNewChatOpen] = useState(false);
  const [isNewGroupModalOpen, setIsNewGroupModalOpen] = useState(false);
  const [isGroupInfoOpen, setIsGroupInfoOpen] = useState(false);
  const [searchContactQuery, setSearchContactQuery] = useState('');
  const [discoveredUsers, setDiscoveredUsers] = useState<any[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [isOtherTyping, setIsOtherTyping] = useState(false);
  const [otherPresence, setOtherPresence] = useState<{ status: string; lastSeenAt?: string | null }>({
    status: 'offline',
  });

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const socketIdRef = useRef<string>(`mob_sock_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`);
  const syncCursorRef = useRef(0);

  const convController = ConversationsModule.getController();
  const msgController = MessagesModule.getController();
  const contactsController = ContactsModule.getController();
  const mediaController = MediaModule.getController();
  const realtime = RealtimeService.getInstance();

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePreviewUrl, setFilePreviewUrl] = useState<string | null>(null);
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const authHeader = token ? `Bearer ${token}` : undefined;
  const [activeCall, setActiveCall] = useState<CallSession | null>(null);
  const [liveLocation, setLiveLocation] = useState<LiveLocationSession | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const locationService = LocationModule.getService();

  const startLiveLocation = () => {
    if (!activeConvId || !navigator.geolocation || !user?.userId) { setLocationError('Location permission is unavailable.'); return; }
    navigator.geolocation.getCurrentPosition((position) => {
      const result = locationService.start(user.userId, { conversationId: activeConvId, durationMinutes: 30, initialLocation: { latitude: position.coords.latitude, longitude: position.coords.longitude, accuracy: position.coords.accuracy } });
      if (result.success && result.session) { setLiveLocation(result.session); setLocationError(null); } else setLocationError(result.error || 'Unable to share location.');
    }, () => setLocationError('Location permission was denied.'));
  };

  const stopLiveLocation = () => { if (liveLocation && user?.userId) { locationService.end(user.userId, liveLocation.id); setLiveLocation(null); } };

  useEffect(() => {
    const started = (payload: { session?: LiveLocationSession }) => { if (payload.session?.conversationId === activeConvId && payload.session.ownerId !== user?.userId) setLiveLocation(payload.session); };
    const updated = (payload: { session?: LiveLocationSession }) => { if (payload.session?.id === liveLocation?.id) setLiveLocation(payload.session); };
    const ended = (payload: { sessionId?: string }) => { if (payload.sessionId === liveLocation?.id) setLiveLocation(null); };
    realtime.on('location:started', started); realtime.on('location:updated', updated); realtime.on('location:ended', ended); realtime.on('location:expired', ended);
    return () => { realtime.off('location:started', started); realtime.off('location:updated', updated); realtime.off('location:ended', ended); realtime.off('location:expired', ended); };
  }, [activeConvId, user?.userId, liveLocation?.id, realtime]);

  const handleStartCall = async (type: CallType) => {
    if (!activeConv?.otherParticipant?.id) return;
    const currentUserId = user?.userId || 'a1111111-1111-4111-8111-111111111111';
    const callsService = CallsService.getInstance();
    const res = await callsService.initiateCall(currentUserId, {
      recipientId: activeConv.otherParticipant.id,
      conversationId: activeConv.id,
      type,
    });
    if (res.success && res.call) {
      setActiveCall(res.call);
      setTimeout(async () => {
        await callsService.respondToCall(activeConv.otherParticipant!.id, res.call!.id, 'ringing');
        setTimeout(async () => {
          await callsService.respondToCall(activeConv.otherParticipant!.id, res.call!.id, 'accept');
          await callsService.markConnected(activeConv.otherParticipant!.id, res.call!.id);
          const updated = await callsService.getCallSession(currentUserId, res.call!.id);
          if (updated.success && updated.call) {
            setActiveCall(updated.call);
          }
        }, 1800);
      }, 1000);
    }
  };

  // 1. Establish Realtime Socket Connection on Auth
  useEffect(() => {
    if (!authHeader || !user) return;
    const socketId = socketIdRef.current;
    realtime.handleConnection(socketId, authHeader);

    return () => {
      realtime.handleDisconnect(socketId);
    };
  }, [authHeader, user]);

  // 2. Load conversations
  const loadConversations = async () => {
    if (!authHeader) return;
    try {
      const res = await convController.listUserConversations(authHeader);
      if (res.success && res.data) {
        setConversations(res.data.conversations);
      }
    } catch (e) {
      console.error('Error loading mobile conversations', e);
    }
  };

  useEffect(() => {
    loadConversations();
  }, [authHeader]);

  // 3. Load active conversation messages & subscribe to Realtime room
  useEffect(() => {
    if (!activeConvId || !authHeader) return;
    const socketId = socketIdRef.current;

    // Join conversation room in realtime gateway
    realtime.subscribeToConversationRoom(socketId, activeConvId);

    // Initial load of messages
    const loadMessages = async () => {
      try {
        const sync = await msgController.getSyncChanges(authHeader, syncCursorRef.current);
        if (sync.success && sync.data) syncCursorRef.current = sync.data.nextCursor;
        const res = await msgController.getMessages(authHeader, activeConvId);
        if (res.success && res.data) {
          setMessages(res.data.messages);
          scrollToBottom();

          // Automatically mark conversation as read upon viewing
          await msgController.markAsRead(authHeader, activeConvId);
          loadConversations();
        }
      } catch (e) {
        console.error('Error loading mobile messages', e);
      }
    };

    // Load initial presence of other participant
    if (activeConv?.otherParticipant?.id) {
      contactsController.getUserPresence(authHeader, activeConv.otherParticipant.id).then((res: any) => {
        if (res.success && res.data) {
          setOtherPresence({ status: res.data.status, lastSeenAt: res.data.lastSeenAt });
        }
      });
    }

    // Load detailed conversation metadata (roles, members, settings)
    convController.getConversationById(authHeader, activeConvId).then((res) => {
      if (res.success && res.data) {
        setActiveConvDetail(res.data);
          setDisappearingDuration(res.data.disappearingDuration || DisappearingMessageDuration.OFF);
      }
    });

    loadMessages();
    setIsOtherTyping(false);

    return () => {
      realtime.unsubscribeFromConversationRoom(socketId, activeConvId);
      setActiveConvDetail(null);
    };
  }, [activeConvId, authHeader]);

  // 4. Realtime Event Handlers (delivery receipts, typing, incoming messages, presence, groups)
  useEffect(() => {
    if (!authHeader) return;

    const handleGroupUpdated = (data: { conversationId: string; conversation: Conversation }) => {
      if (data.conversationId === activeConvId) {
        setActiveConvDetail(data.conversation);
      }
      loadConversations();
    };

    const handleGroupDisbanded = (data: { conversationId: string }) => {
      if (data.conversationId === activeConvId) {
        setActiveConvId(null);
        setActiveConv(null);
        setActiveConvDetail(null);
      }
      loadConversations();
    };

    const handleGroupMemberChanged = () => {
      if (activeConvId) {
        convController.getConversationById(authHeader, activeConvId).then((res) => {
          if (res.success && res.data) {
            setActiveConvDetail(res.data);
          }
        });
      }
      loadConversations();
    };

    const handleMessageReceived = (event: { message: Message; conversationId: string }) => {
      // If for currently open conversation
      if (event.conversationId === activeConvId) {
        setMessages((prev) => {
          // Check deduplication
          if (prev.some((m) => m.id === event.message.id || (m.clientMessageId && m.clientMessageId === event.message.clientMessageId))) {
            return prev;
          }
          return [...prev, event.message];
        });
        scrollToBottom();

        // If recipient is viewing the chat, automatically mark as read
        if (event.message.senderId !== user?.userId) {
          msgController.markAsRead(authHeader, activeConvId, { upToMessageId: event.message.id });
        }
      }

      // Update conversations list summary
      loadConversations();
    };

    const handleStatusUpdate = (event: {
      messageId: string;
      conversationId: string;
      status: MessageStatus;
      updatedAt: string;
    }) => {
      if (event.conversationId === activeConvId) {
        setMessages((prev) =>
          prev.map((m) => (m.id === event.messageId ? { ...m, status: event.status, updatedAt: event.updatedAt } : m))
        );
      }
      // Also update last message status in conversation list
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id === event.conversationId && c.lastMessage && c.lastMessage.id === event.messageId) {
            return {
              ...c,
              lastMessage: {
                ...c.lastMessage,
                status: event.status,
              },
            };
          }
          return c;
        })
      );
    };

    const handleBatchStatusUpdate = (event: {
      messageIds: string[];
      conversationId: string;
      status: MessageStatus;
      updatedAt: string;
    }) => {
      if (event.conversationId === activeConvId) {
        const idSet = new Set(event.messageIds);
        setMessages((prev) =>
          prev.map((m) => (idSet.has(m.id) ? { ...m, status: event.status, updatedAt: event.updatedAt } : m))
        );
      }
    };

    const handleMessageUpdated = (event: { messageId: string; conversationId: string; content: string; isEdited: boolean; editedAt: string; linkPreview?: Message['linkPreview'] }) => {
      if (event.conversationId === activeConvId) setMessages((prev) => prev.map((message) => message.id === event.messageId ? { ...message, content: event.content, isEdited: event.isEdited, editedAt: event.editedAt, linkPreview: event.linkPreview } : message));
    };
    const handleMessageDeleted = (event: { messageId: string; conversationId: string; isDeletedForEveryone: boolean; deletedBy: string; deletedAt: string }) => {
      if (event.conversationId === activeConvId && event.isDeletedForEveryone) setMessages((prev) => prev.map((message) => message.id === event.messageId ? { ...message, isDeleted: true, content: 'This message was deleted', attachments: undefined, reactions: [] } : message));
    };
    const handleMessagePin = (event: { messageId: string; conversationId: string; pinned: boolean; pinnedBy: string; pinnedAt?: string }) => {
      if (event.conversationId === activeConvId) setMessages((prev) => prev.map((message) => message.id === event.messageId ? { ...message, isPinned: event.pinned, pinnedBy: event.pinnedBy, pinnedAt: event.pinnedAt } : message));
    };

    const handleTypingIndicator = (event: { conversationId: string; userId: string; isTyping: boolean }) => {
      if (event.conversationId === activeConvId && event.userId !== user?.userId) {
        setIsOtherTyping(event.isTyping);
      }
    };

    const handlePresenceUpdate = (event: { userId: string; status: string; lastSeenAt: string }) => {
      if (activeConv?.otherParticipant?.id === event.userId) {
        setOtherPresence({ status: event.status, lastSeenAt: event.lastSeenAt });
      }
      setConversations((prev) =>
        prev.map((c) => {
          if (c.otherParticipant && c.otherParticipant.id === event.userId) {
            return {
              ...c,
              otherParticipant: {
                ...c.otherParticipant,
                presenceStatus: event.status as PresenceStatus,
                lastSeenAt: event.lastSeenAt,
              },
            };
          }
          return c;
        })
      );
    };

    realtime.on('message:received', handleMessageReceived);
    realtime.on('message:updated', handleMessageUpdated);
    realtime.on('message:deleted', handleMessageDeleted);
    realtime.on('message:pinned', handleMessagePin);
    realtime.on('message:unpinned', handleMessagePin);
    realtime.on('message:status_update', handleStatusUpdate);
    realtime.on('message:batch_status_update', handleBatchStatusUpdate);
    realtime.on('typing:indicator', handleTypingIndicator);
    realtime.on('presence:update', handlePresenceUpdate);
    realtime.on('group:updated', handleGroupUpdated);
    realtime.on('group:disbanded', handleGroupDisbanded);
    realtime.on('group:member_added', handleGroupMemberChanged);
    realtime.on('group:member_removed', handleGroupMemberChanged);
    realtime.on('group:member_left', handleGroupMemberChanged);
    realtime.on('group:role_updated', handleGroupMemberChanged);
    realtime.on('group:ownership_transferred', handleGroupMemberChanged);

    return () => {
      realtime.off('message:received', handleMessageReceived);
      realtime.off('message:updated', handleMessageUpdated);
      realtime.off('message:deleted', handleMessageDeleted);
      realtime.off('message:pinned', handleMessagePin);
      realtime.off('message:unpinned', handleMessagePin);
      realtime.off('message:status_update', handleStatusUpdate);
      realtime.off('message:batch_status_update', handleBatchStatusUpdate);
      realtime.off('typing:indicator', handleTypingIndicator);
      realtime.off('presence:update', handlePresenceUpdate);
      realtime.off('group:updated', handleGroupUpdated);
      realtime.off('group:disbanded', handleGroupDisbanded);
      realtime.off('group:member_added', handleGroupMemberChanged);
      realtime.off('group:member_removed', handleGroupMemberChanged);
      realtime.off('group:member_left', handleGroupMemberChanged);
      realtime.off('group:role_updated', handleGroupMemberChanged);
      realtime.off('group:ownership_transferred', handleGroupMemberChanged);
    };
  }, [activeConvId, authHeader, activeConv, user]);

  const scrollToBottom = () => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  };

  const handleOpenConversation = (conv: ConversationSummaryItem) => {
    setActiveConv(conv);
    setActiveConvId(conv.id);
  };

  const handleStartChatWithUser = async (targetUserId: string) => {
    if (!authHeader) return;
    try {
      const res = await convController.createOrGetDirectConversation(authHeader, { targetUserId });
      if (res.success && res.data) {
        setIsNewChatOpen(false);
        await loadConversations();
        const convSummary: ConversationSummaryItem = {
          id: res.data.id,
          type: res.data.type,
          title: res.data.otherParticipant?.fullName || 'Chat',
          avatarUrl: res.data.otherParticipant?.avatarUrl,
          otherParticipant: res.data.otherParticipant,
          unreadCount: 0,
          isMuted: false,
          updatedAt: res.data.updatedAt,
          createdAt: res.data.createdAt,
        };
        setActiveConv(convSummary);
        setActiveConvId(res.data.id);
      }
    } catch (e) {
      console.error('Error starting direct chat', e);
    }
  };

  // Handle typing debounce in composer
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const text = e.target.value;
    setInputText(text);

    if (!activeConvId) return;

    // Send typing: true
    realtime.sendTypingIndicator(socketIdRef.current, activeConvId, true);

    // Reset debounce timer to stop typing
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    typingTimeoutRef.current = setTimeout(() => {
      realtime.sendTypingIndicator(socketIdRef.current, activeConvId, false);
    }, 2500);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // 50MB limit
    if (file.size > 50 * 1024 * 1024) {
      alert('File size exceeds the 50MB limit');
      return;
    }

    setSelectedFile(file);
    if (file.type.startsWith('image/')) {
      const url = URL.createObjectURL(file);
      setFilePreviewUrl(url);
    } else {
      setFilePreviewUrl(null);
    }
  };

  const handleClearSelectedFile = () => {
    if (filePreviewUrl) {
      URL.revokeObjectURL(filePreviewUrl);
    }
    setSelectedFile(null);
    setFilePreviewUrl(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const getMediaCategory = (mimeType: string): MediaCategory => {
    if (mimeType.startsWith('image/')) return MediaCategory.IMAGE;
    if (mimeType.startsWith('video/')) return MediaCategory.VIDEO;
    if (mimeType.startsWith('audio/')) return MediaCategory.AUDIO;
    if (mimeType === 'application/pdf' || mimeType.includes('document') || mimeType.includes('word') || mimeType.includes('text/plain')) {
      return MediaCategory.DOCUMENT;
    }
    return MediaCategory.FILE;
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const clean = inputText.trim();
    if ((!clean && !selectedFile) || !activeConvId || !authHeader || isSending || isUploadingMedia) return;

    // Stop typing immediately upon sending
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    realtime.sendTypingIndicator(socketIdRef.current, activeConvId, false);

    setIsSending(true);
    const clientMessageId = `mob_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    let attachmentIds: string[] = [];
    const fileToUpload = selectedFile;

    // Clear file selection from composer
    setSelectedFile(null);
    setFilePreviewUrl(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }

    try {
      if (fileToUpload) {
        setIsUploadingMedia(true);
        setUploadProgress('Preparing upload...');

        const category = getMediaCategory(fileToUpload.type);
        const initRes = await mediaController.initUpload(authHeader, {
          originalFileName: fileToUpload.name,
          mimeType: fileToUpload.type || 'application/octet-stream',
          fileSizeBytes: fileToUpload.size,
          mediaCategory: category,
          conversationId: activeConvId,
        });

        if (!initRes.success || !initRes.data) {
          const errMsg = !initRes.success && 'error' in initRes ? initRes.error.message : 'Failed to initialize upload';
          throw new Error(errMsg);
        }

        setUploadProgress('Uploading file bytes...');
        const arrayBuf = await fileToUpload.arrayBuffer();
        const buffer = Buffer.from(arrayBuf);

        const uploadRes = await mediaController.uploadData(
          authHeader,
          initRes.data.attachmentId,
          buffer,
          fileToUpload.type
        );

        if (!uploadRes.success || !uploadRes.data) {
          const errMsg = !uploadRes.success && 'error' in uploadRes ? uploadRes.error.message : 'Failed to upload media';
          throw new Error(errMsg);
        }

        attachmentIds.push(initRes.data.attachmentId);
      }

      setUploadProgress(null);
      setIsUploadingMedia(false);

      // Optimistic message bubble with SENDING status
      const optimisticMsg: Message = {
        id: `opt_${Date.now()}`,
        conversationId: activeConvId,
        senderId: user?.userId || 'me',
        type: fileToUpload
          ? fileToUpload.type.startsWith('image/')
            ? MessageType.IMAGE
            : fileToUpload.type.startsWith('video/')
            ? MessageType.VIDEO
            : fileToUpload.type.startsWith('audio/')
            ? MessageType.AUDIO
            : MessageType.FILE
          : MessageType.TEXT,
        content: clean || (fileToUpload ? fileToUpload.name : ''),
        status: MessageStatus.SENDING,
        isEdited: false,
        clientMessageId,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, optimisticMsg]);
      setInputText('');
      scrollToBottom();

      const res = await msgController.sendMessage(authHeader, activeConvId, {
        content: clean || (fileToUpload ? fileToUpload.name : undefined),
        type: optimisticMsg.type,
        clientMessageId,
        attachmentIds: attachmentIds.length > 0 ? attachmentIds : undefined,
      });

      if (res.success && res.data) {
        // Replace optimistic message with confirmed server message
        setMessages((prev) =>
          prev.map((m) => (m.clientMessageId === clientMessageId ? res.data! : m))
        );
        scrollToBottom();
        loadConversations();
      }
    } catch (e) {
      console.error('Error sending message', e);
      // Mark optimistic message as failed
      setMessages((prev) =>
        prev.map((m) => (m.clientMessageId === clientMessageId ? { ...m, status: MessageStatus.FAILED } : m))
      );
    } finally {
      setIsSending(false);
      setIsUploadingMedia(false);
      setUploadProgress(null);
    }
  };

  const handlePinMessage = async (message: Message) => {
    if (!authHeader || !activeConvId || message.isDeleted) return;
    const res = await msgController.pinMessage(authHeader, activeConvId, message.id, !message.isPinned);
    if (res.success && res.data) setMessages((prev) => prev.map((item) => item.id === message.id ? { ...item, isPinned: res.data!.pinned, pinnedAt: res.data!.pinnedAt, pinnedBy: res.data!.pinnedBy } : item));
  };

  const handleSaveMessage = async (message: Message) => {
    if (!authHeader || !activeConvId || message.isDeleted) return;
    if (message.isSaved) {
      const res = await msgController.unsaveMessage(authHeader, message.id);
      if (res.success) setMessages((prev) => prev.map((item) => item.id === message.id ? { ...item, isSaved: false } : item));
      return;
    }
    const res = await msgController.saveMessage(authHeader, activeConvId, message.id);
    if (res.success) setMessages((prev) => prev.map((item) => item.id === message.id ? { ...item, isSaved: true } : item));
  };

  // Search contacts for new chat
  useEffect(() => {
    if (!searchContactQuery.trim() || !authHeader) {
      setDiscoveredUsers([]);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const res = await contactsController.searchUsers(authHeader, searchContactQuery);
        if (res.success && res.data) {
          setDiscoveredUsers(res.data.users);
        }
      } catch (e) {
        console.error('Error searching contacts', e);
      }
    }, 200);

    return () => clearTimeout(timer);
  }, [searchContactQuery, authHeader]);

  // Helper to render message receipt tick status
  const renderReceiptIcon = (status: MessageStatus) => {
    switch (status) {
      case MessageStatus.READ:
        return <CheckCheck className="w-3.5 h-3.5 text-[#D4AF37]" title="Read" />;
      case MessageStatus.DELIVERED:
        return <CheckCheck className="w-3.5 h-3.5 text-[#A5D2BC]" title="Delivered" />;
      case MessageStatus.SENT:
        return <Check className="w-3.5 h-3.5 text-[#A5D2BC]" title="Sent" />;
      case MessageStatus.SENDING:
        return <Clock className="w-3 h-3 text-[#677E73] animate-pulse" title="Sending..." />;
      default:
        return <Check className="w-3.5 h-3.5 text-[#677E73]" />;
    }
  };

  // If in active chat view
  if (activeConvId && activeConv) {
    const isOnline = otherPresence.status === 'online';
    const isGroup = activeConv.type === ConversationType.GROUP || activeConvDetail?.type === ConversationType.GROUP;
    const myMember = activeConvDetail?.members?.find((m) => m.userId === user?.userId);
    const userRole = myMember?.role;
    const isRestrictedByGroupSettings = isGroup && activeConvDetail?.settings?.onlyAdminsCanPost && userRole === ConversationMemberRole.MEMBER;
    const memberCount = activeConvDetail?.members?.length ?? 1;

    return (
      <div className="flex flex-col h-full bg-[#0F1411] text-[#F0F4F2] relative">
        {activeCall && (
          <MobileActiveCallScreen
            currentUserId={user?.userId || 'a1111111-1111-4111-8111-111111111111'}
            call={activeCall}
            onClose={() => setActiveCall(null)}
          />
        )}
        {/* Chat App Bar */}
        <div className="h-14 px-3 bg-[#161E1A] border-b border-[#24322B] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              onClick={() => {
                setActiveConvId(null);
                setActiveConv(null);
                setActiveConvDetail(null);
              }}
              className="p-1 rounded-full text-[#9AAFA5] hover:text-white hover:bg-[#0F1411]"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div
              className="flex items-center gap-2 min-w-0 cursor-pointer"
              onClick={() => {
                if (isGroup) {
                  setIsGroupInfoOpen(true);
                }
              }}
            >
              {isGroup ? (
                <div className="w-8 h-8 rounded-full bg-[#0F5A38] text-[#D4AF37] flex items-center justify-center font-bold text-xs border border-[#D4AF37]/30 shrink-0">
                  <Users className="w-4 h-4" />
                </div>
              ) : (
                <Avatar name={activeConv.title} size="sm" status={isOnline ? 'online' : 'offline'} />
              )}
              <div className="min-w-0">
                <div className="text-xs font-bold truncate max-w-[130px] flex items-center gap-1">
                  <span>{activeConv.title}</span>
                  {isGroup && (
                    <span className="text-[9px] px-1 py-0.2 bg-[#0F5A38] text-[#D4AF37] rounded font-medium">
                      Group
                    </span>
                  )}
                </div>
                {isGroup ? (
                  <div className="text-[10px] text-[#9AAFA5] flex items-center gap-1">
                    <span>{memberCount} members</span>
                    {userRole && (
                      <span className="text-[9px] text-[#D4AF37] capitalize font-medium">({userRole})</span>
                    )}
                  </div>
                ) : isOtherTyping ? (
                  <div className="text-[10px] text-[#D4AF37] italic flex items-center gap-1 font-medium">
                    <span className="flex gap-0.5">
                      <span className="w-1 h-1 bg-[#D4AF37] rounded-full animate-bounce" />
                      <span className="w-1 h-1 bg-[#D4AF37] rounded-full animate-bounce [animation-delay:0.15s]" />
                      <span className="w-1 h-1 bg-[#D4AF37] rounded-full animate-bounce [animation-delay:0.3s]" />
                    </span>
                    typing...
                  </div>
                ) : (
                  <div className={`text-[10px] flex items-center gap-1 ${isOnline ? 'text-[#10B981]' : 'text-[#677E73]'}`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${isOnline ? 'bg-[#10B981]' : 'bg-[#677E73]'}`} />
                    {isOnline ? 'Online' : otherPresence.lastSeenAt ? `Last seen ${new Date(otherPresence.lastSeenAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : `@${activeConv.otherParticipant?.handle || 'user'}`}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-[#9AAFA5]">
            {isGroup ? (
              <button
                onClick={() => setIsGroupInfoOpen(true)}
                className="p-1.5 rounded-lg hover:text-[#D4AF37] hover:bg-[#0F1411] text-[#9AAFA5]"
                title="Group Info"
              >
                <Info className="w-4 h-4" />
              </button>
            ) : (
              <>
                <button
                  onClick={() => handleStartCall(CallType.AUDIO)}
                  className="p-1.5 rounded-lg hover:text-[#10B981] hover:bg-[#0F1411] transition-colors"
                  title="Audio call"
                >
                  <Phone className="w-4 h-4" />
                </button>
                <button
                  onClick={() => handleStartCall(CallType.VIDEO)}
                  className="p-1.5 rounded-lg hover:text-[#D4AF37] hover:bg-[#0F1411] transition-colors"
                  title="Video call"
                >
                  <Video className="w-4 h-4" />
                </button>
              </>
            )}
            <button className="p-1.5 rounded-lg hover:text-white hover:bg-[#0F1411]">
              <MoreVertical className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Message List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-4 text-[#9AAFA5]">
              <div className="w-10 h-10 rounded-full bg-[#161E1A] flex items-center justify-center text-[#D4AF37] mb-2">
                <MessageSquare className="w-5 h-5" />
              </div>
              <p className="text-xs font-semibold text-white">No messages yet</p>
              <p className="text-[11px] text-[#677E73]">Say salam to start the conversation!</p>
            </div>
          ) : (
            messages.map((msg) => {
              const isMe = msg.senderId === user?.userId;
              const isDeleted = msg.isDeleted;
              const time = new Date(msg.createdAt).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              });

              return (
                <div
                  key={msg.id}
                  className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[82%] px-3 py-2 rounded-2xl text-xs space-y-1.5 shadow-sm ${
                      isMe
                        ? 'bg-[#0F5A38] text-white rounded-br-none border border-[#419E70]/30'
                        : 'bg-[#161E1A] text-[#F0F4F2] rounded-bl-none border border-[#24322B]'
                    }`}
                  >
                    {!isDeleted && <div className="flex justify-end gap-1 -mt-1 mb-1 opacity-0 group-hover:opacity-100 transition-opacity"><button type="button" onClick={() => handlePinMessage(msg)} className="p-1 text-[#9AAFA5] hover:text-[#D4AF37]" title={msg.isPinned ? 'Unpin message' : 'Pin message'}><Pin className={`w-3 h-3 ${msg.isPinned ? 'fill-current text-[#D4AF37]' : ''}`} /></button><button type="button" onClick={() => handleSaveMessage(msg)} className="p-1 text-[#9AAFA5] hover:text-[#D4AF37]" title={msg.isSaved ? 'Unsave message' : 'Save message'}><Bookmark className={`w-3 h-3 ${msg.isSaved ? 'fill-current text-[#D4AF37]' : ''}`} /></button></div>}
                    {msg.isPinned && !isDeleted && <div className="flex items-center gap-1 text-[9px] text-[#D4AF37]"><Pin className="w-3 h-3 fill-current" />Pinned</div>}
                    {/* Attachments rendering */}
                    {!isDeleted && msg.attachments && msg.attachments.length > 0 && (
                      <div className="space-y-1.5">
                        {msg.attachments.map((att) => {
                          const isImage = att.mimeType.startsWith('image/');
                          const isVideo = att.mimeType.startsWith('video/');
                          const isAudio = att.mimeType.startsWith('audio/');

                          return (
                            <div key={att.id} className="rounded-xl overflow-hidden bg-black/20">
                              {isImage ? (
                                <img
                                  src={att.url}
                                  alt={att.fileName}
                                  className="max-h-48 max-w-full rounded-lg object-contain cursor-pointer"
                                  onClick={() => window.open(att.url, '_blank')}
                                />
                              ) : isVideo ? (
                                <video src={att.url} controls className="max-h-48 max-w-full rounded-lg" />
                              ) : isAudio ? (
                                <audio src={att.url} controls className="w-full max-w-xs my-1" />
                              ) : (
                                <a
                                  href={att.url}
                                  download={att.fileName}
                                  className="flex items-center gap-2 p-1.5 rounded-lg bg-black/30 hover:bg-black/40 transition-colors text-xs"
                                >
                                  <FileText className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                                  <div className="flex-1 min-w-0">
                                    <p className="font-medium truncate text-[11px]">{att.fileName}</p>
                                    <p className="text-[9px] text-white/60">
                                      {(att.fileSize / 1024).toFixed(1)} KB
                                    </p>
                                  </div>
                                  <Download className="w-3 h-3 text-white/80 shrink-0" />
                                </a>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {isDeleted ? <p className="italic text-white/50">This message was deleted</p> : msg.content && (
                      <p className="leading-relaxed break-words whitespace-pre-wrap">{msg.content}</p>
                    )}
                    {!isDeleted && msg.linkPreview?.status === 'ready' && (
                      <div className="mt-2 rounded-lg border border-[#2C4035] bg-[#0F1411]/60 p-2">
                        <div className="text-[9px] uppercase text-[#D4AF37]">{msg.linkPreview.siteName || msg.linkPreview.domain}</div>
                        {msg.linkPreview.title && <div className="mt-1 text-xs font-semibold text-white">{msg.linkPreview.title}</div>}
                        {msg.linkPreview.description && <div className="mt-1 text-[10px] text-[#9AAFA5]">{msg.linkPreview.description}</div>}
                      </div>
                    )}
                    {!isDeleted && msg.poll && (
                      <div className="mt-2 rounded-lg border border-[#2C4035] bg-[#0F1411]/60 p-2">
                        <div className="text-xs font-semibold text-white">{msg.poll.question}</div>
                        {msg.poll.options.map((option) => <button key={option.id} type="button" className="mt-1 block w-full rounded border border-[#24322B] px-2 py-1 text-left text-[10px] text-[#D2E8DD]">{option.text}</button>)}
                      </div>
                    )}
                    <div
                      className={`flex items-center gap-1 text-[9.5px] ${
                        isMe ? 'justify-end text-[#A5D2BC]' : 'justify-start text-[#677E73]'
                      }`}
                    >
                      <span>{time}</span>
                      {msg.isEdited && !isDeleted && <span className="italic text-[#D4AF37]">(edited)</span>}
                      {isMe && <span>{renderReceiptIcon(msg.status)}</span>}
                    </div>
                  </div>
                </div>
              );
            })
          )}

          {/* Ephemeral Realtime Typing Bubble */}
          {isOtherTyping && (
            <div className="flex justify-start">
              <div className="bg-[#161E1A] text-[#9AAFA5] border border-[#24322B] px-3 py-1.5 rounded-2xl rounded-bl-none text-xs flex items-center gap-1.5 shadow-sm">
                <span className="italic text-[11px]">{activeConv.title} is typing</span>
                <span className="flex gap-1">
                  <span className="w-1.5 h-1.5 bg-[#D4AF37] rounded-full animate-pulse" />
                  <span className="w-1.5 h-1.5 bg-[#D4AF37] rounded-full animate-pulse [animation-delay:0.2s]" />
                  <span className="w-1.5 h-1.5 bg-[#D4AF37] rounded-full animate-pulse [animation-delay:0.4s]" />
                </span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Flutter Anti-Zero-Width Message Composer (Strictly Preserved Layout with Attachments) */}
        <div className="border-t border-[#24322B] bg-[#161E1A]">
          {/* File Preview Bar */}
          {selectedFile && (
            <div className="px-3 py-1.5 bg-[#0F1411] border-b border-[#24322B] flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                {filePreviewUrl ? (
                  <img
                    src={filePreviewUrl}
                    alt="Preview"
                    className="w-8 h-8 rounded object-cover border border-[#24322B]"
                  />
                ) : (
                  <div className="w-8 h-8 rounded bg-[#24322B] flex items-center justify-center text-[#D4AF37]">
                    <FileText className="w-4 h-4" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-[11px] text-white font-medium truncate max-w-[170px]">{selectedFile.name}</p>
                  <p className="text-[9px] text-[#9AAFA5]">{(selectedFile.size / 1024).toFixed(1)} KB</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleClearSelectedFile}
                className="p-1 rounded-full text-[#9AAFA5] hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Upload progress */}
          {isUploadingMedia && (
            <div className="px-3 py-1 bg-[#0F5A38]/30 border-b border-[#419E70]/30 flex items-center gap-1.5 text-[10px] text-[#A5D2BC]">
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>{uploadProgress || 'Uploading...'}</span>
            </div>
          )}

          {isRestrictedByGroupSettings ? (
            <div className="min-h-[52px] w-full p-3 flex items-center justify-center gap-2 text-xs text-[#9AAFA5] bg-[#161E1A] border-t border-[#24322B]">
              <Lock className="w-4 h-4 text-[#D4AF37]" />
              <span>Only group administrators can send messages</span>
            </div>
          ) : (
            <form
              onSubmit={handleSendMessage}
              className="min-h-[52px] w-full p-2 flex items-center gap-1.5 shrink-0"
            >
              {liveLocation && <div className="absolute -translate-y-14 left-2 right-2 flex items-center justify-between rounded-xl border border-[#D4AF37]/40 bg-[#161E1A] px-3 py-2 text-[11px]"><span className="flex items-center gap-1.5 text-[#D2E8DD]"><MapPin className="h-3.5 w-3.5 text-[#D4AF37]" />Live location active</span><button type="button" onClick={stopLiveLocation} className="text-[#FCA5A5]">Stop</button></div>}
              {locationError && <span className="text-[9px] text-[#FCA5A5]">{locationError}</span>}
              <button type="button" onClick={startLiveLocation} className="p-1.5 text-[#9AAFA5] hover:text-[#D4AF37] rounded-lg" title="Share live location"><MapPin className="w-4 h-4" /></button>
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileSelect}
                className="hidden"
                accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.txt"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="p-1.5 text-[#9AAFA5] hover:text-[#D4AF37] rounded-lg"
                title="Attach media"
              >
                <Paperclip className="w-4 h-4" />
              </button>

              {/* Full flex-1 expansion ensures input never collapses to zero width */}
              <div className="flex-1 relative min-w-0">
                <input
                  type="text"
                  value={inputText}
                  onChange={handleInputChange}
                  placeholder={selectedFile ? 'Add a caption...' : 'Type a message...'}
                  maxLength={4000}
                  className="w-full px-3 py-1.5 text-xs bg-[#0F1411] text-white placeholder-[#677E73] rounded-full border border-[#24322B] focus:outline-none focus:border-[#D4AF37]"
                />
              </div>

              <button
                type="submit"
                disabled={(!inputText.trim() && !selectedFile) || isSending || isUploadingMedia}
                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                  (inputText.trim() || selectedFile) && !isSending && !isUploadingMedia
                    ? 'bg-[#0F5A38] text-[#D4AF37]'
                    : 'bg-[#24322B] text-[#677E73]'
                }`}
              >
                {isSending || isUploadingMedia ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#A5D2BC]" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
              </button>
            </form>
          )}
        </div>

        {/* Group Info Modal */}
        {isGroupInfoOpen && activeConvDetail && (
          <GroupInfoModal
            conversation={activeConvDetail}
            currentUserId={user?.userId || ''}
            onClose={() => setIsGroupInfoOpen(false)}
            onGroupUpdated={(updated) => {
              setActiveConvDetail(updated);
              setActiveConv((prev) => (prev ? { ...prev, title: updated.title } : null));
              loadConversations();
            }}
            onLeaveGroup={() => {
              setIsGroupInfoOpen(false);
              setActiveConvId(null);
              setActiveConv(null);
              setActiveConvDetail(null);
              loadConversations();
            }}
          />
        )}
      </div>
    );
  }

  // Conversation List View
  const filtered = conversations.filter((c) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      c.title.toLowerCase().includes(q) ||
      (c.lastMessage?.content && c.lastMessage.content.toLowerCase().includes(q))
    );
  });

  return (
    <div className="flex flex-col h-full bg-[#0F1411] text-[#F0F4F2] relative">
      {/* Search Input */}
      <div className="p-3 bg-[#161E1A] border-b border-[#24322B]">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#9AAFA5] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search chats or messages..."
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#0F1411] text-white placeholder-[#677E73] rounded-lg border border-[#24322B] focus:outline-none focus:border-[#D4AF37]"
          />
        </div>
      </div>

      {/* Conversation List */}
      <div className="flex-1 overflow-y-auto divide-y divide-[#24322B]/50 p-1">
        {filtered.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center p-6 text-center text-[#9AAFA5] space-y-2">
            <MessageSquare className="w-8 h-8 text-[#677E73]" />
            <p className="text-xs font-semibold text-white">No chats yet</p>
            <p className="text-[11px] text-[#677E73]">
              Tap the green chat button to start your first conversation.
            </p>
          </div>
        ) : (
          filtered.map((conv) => {
            const hasUnread = conv.unreadCount > 0;
            const timeStr = conv.lastMessage
              ? new Date(conv.lastMessage.createdAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : new Date(conv.createdAt).toLocaleDateString([], {
                  month: 'short',
                  day: 'numeric',
                });

            const isGroup = conv.type === ConversationType.GROUP;

            return (
              <div
                key={conv.id}
                onClick={() => handleOpenConversation(conv)}
                className="p-2.5 rounded-lg flex items-center gap-3 cursor-pointer hover:bg-[#161E1A] transition-colors"
              >
                {isGroup ? (
                  <div className="w-10 h-10 rounded-full bg-[#0F5A38] text-[#D4AF37] flex items-center justify-center font-bold text-sm border border-[#D4AF37]/30 shrink-0">
                    <Users className="w-5 h-5" />
                  </div>
                ) : (
                  <Avatar
                    name={conv.title}
                    size="md"
                    status={conv.otherParticipant?.presenceStatus === 'online' ? 'online' : 'offline'}
                  />
                )}

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-0.5">
                    <div className="flex items-center gap-1.5 truncate max-w-[130px]">
                      <span className="text-xs font-semibold text-white truncate">
                        {conv.title}
                      </span>
                      {isGroup && (
                        <span className="text-[8px] px-1 py-0.2 bg-[#0F5A38] text-[#D4AF37] rounded font-medium shrink-0">
                          Group
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-[#677E73]">{timeStr}</span>
                  </div>

                  <div className="flex items-center justify-between">
                    <p className="text-[11px] text-[#9AAFA5] truncate max-w-[150px] flex items-center gap-1">
                      {conv.lastMessage?.senderId === user?.userId && conv.lastMessage?.status && (
                        <span>{renderReceiptIcon(conv.lastMessage.status)}</span>
                      )}
                      <span>{conv.lastMessage ? conv.lastMessage.content : 'No messages yet'}</span>
                    </p>
                    {hasUnread && (
                      <span className="text-[10px] bg-[#D4AF37] text-[#141D18] font-bold px-1.5 py-0.2 rounded-full font-mono">
                        {conv.unreadCount}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Floating Action Buttons: New Group & New Chat */}
      <div className="absolute right-4 bottom-4 flex flex-col gap-2 z-40">
        <button
          onClick={() => setIsNewGroupModalOpen(true)}
          className="w-10 h-10 rounded-full bg-[#161E1A] text-[#D4AF37] shadow-lg flex items-center justify-center hover:bg-[#24322B] transition-colors border border-[#D4AF37]/30 self-end"
          title="Create Group"
        >
          <Users className="w-4 h-4" />
        </button>
        <button
          onClick={() => setIsNewChatOpen(true)}
          className="w-12 h-12 rounded-full bg-[#0F5A38] text-[#D4AF37] shadow-lg flex items-center justify-center hover:bg-[#419E70] transition-colors border border-[#D4AF37]/30"
          title="New Direct Chat"
        >
          <Plus className="w-5 h-5" />
        </button>
      </div>

      {/* Create Group Modal */}
      {isNewGroupModalOpen && (
        <CreateGroupModal
          currentUserId={user?.userId || ''}
          onClose={() => setIsNewGroupModalOpen(false)}
          onGroupCreated={(createdGroup) => {
            setIsNewGroupModalOpen(false);
            loadConversations();
            setActiveConv({
              id: createdGroup.id,
              type: ConversationType.GROUP,
              title: createdGroup.title,
              unreadCount: 0,
              createdAt: createdGroup.createdAt,
            });
            setActiveConvId(createdGroup.id);
            setActiveConvDetail(createdGroup);
          }}
        />
      )}

      {/* New Chat Contacts Modal */}
      {isNewChatOpen && (
        <div className="absolute inset-0 bg-[#0F1411]/95 z-50 flex flex-col p-4 animate-in fade-in duration-150">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-[#D4AF37]" />
              New Conversation
            </h3>
            <button
              onClick={() => setIsNewChatOpen(false)}
              className="text-xs text-[#9AAFA5] hover:text-white"
            >
              Cancel
            </button>
          </div>

          <div className="relative mb-3">
            <Search className="w-3.5 h-3.5 text-[#9AAFA5] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchContactQuery}
              onChange={(e) => setSearchContactQuery(e.target.value)}
              placeholder="Search by name, @handle, or phone..."
              autoFocus
              className="w-full pl-8 pr-3 py-2 text-xs bg-[#161E1A] text-white placeholder-[#677E73] rounded-lg border border-[#24322B] focus:outline-none focus:border-[#D4AF37]"
            />
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#24322B]/40">
            {discoveredUsers.length === 0 ? (
              <div className="py-8 text-center text-[#9AAFA5] text-xs">
                {searchContactQuery ? 'No users found.' : 'Search for friends to start chatting.'}
              </div>
            ) : (
              discoveredUsers.map((u) => (
                <div
                  key={u.id}
                  onClick={() => handleStartChatWithUser(u.id)}
                  className="py-2.5 px-2 flex items-center justify-between hover:bg-[#161E1A] rounded-lg cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <Avatar name={u.fullName} size="sm" />
                    <div>
                      <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                        {u.fullName}
                        {u.isVerified && (
                          <Badge variant="primary" size="sm">Verified</Badge>
                        )}
                      </div>
                      <div className="text-[10px] text-[#9AAFA5]">@{u.handle}</div>
                    </div>
                  </div>
                  <Button variant="ghost" size="sm" className="text-[#D4AF37]">
                    Chat
                  </Button>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
    const handleMessageExpired = (event: { messageId: string; conversationId: string; expiredAt: string }) => {
      if (event.conversationId === activeConvId) setMessages((prev) => prev.map((message) => message.id === event.messageId ? { ...message, isDeleted: true, content: 'This message was deleted', attachments: undefined, poll: undefined, mentions: undefined, reactions: [], deletedAt: event.expiredAt } : message));
    };
  realtime.on('message:expired', handleMessageExpired);
  realtime.off('message:expired', handleMessageExpired);

  const handleDisappearingDurationChange = async (duration: DisappearingMessageDuration) => {
    if (!authHeader || !activeConvId) return;
    const result = await msgController.setDisappearingPolicy(authHeader, activeConvId, { duration });
    if (result.success && result.data) {
      setDisappearingDuration(result.data.duration);
      setActiveConvDetail((previous) => previous ? { ...previous, disappearingDuration: result.data!.duration, disappearingConfiguredBy: result.data!.configuredBy, disappearingConfiguredAt: result.data!.configuredAt } : previous);
    }
  };
            {activeConvDetail && (activeConv.type !== ConversationType.GROUP || [ConversationMemberRole.OWNER, ConversationMemberRole.ADMIN].includes(activeConvDetail.members?.find((m) => m.userId === user?.userId)?.role as ConversationMemberRole)) && <select value={disappearingDuration} onChange={(event) => handleDisappearingDurationChange(Number(event.target.value) as DisappearingMessageDuration)} className="max-w-[92px] rounded border border-[#24322B] bg-[#0F1411] px-1 py-1 text-[9px] text-[#D2E8DD]" title="Disappearing messages"><option value={DisappearingMessageDuration.OFF}>Expiry: Off</option><option value={DisappearingMessageDuration.HOURS_24}>Expiry: 24h</option><option value={DisappearingMessageDuration.DAYS_7}>Expiry: 7d</option><option value={DisappearingMessageDuration.DAYS_30}>Expiry: 30d</option></select>}
                      {msg.expiresAt && !isDeleted && <span className="text-[#D4AF37]">expiring</span>}
