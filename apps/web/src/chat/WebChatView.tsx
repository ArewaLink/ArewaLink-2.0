import React, { useState, useEffect, useRef } from 'react';
import {
  MessageSquare,
  Search,
  Send,
  Phone,
  Video,
  MoreVertical,
  Check,
  CheckCheck,
  Paperclip,
  Smile,
  Shield,
  User,
  Plus,
  Filter,
  Ban,
  Clock,
  FileText,
  Download,
  Image as ImageIcon,
  Film,
  Music,
  Loader2,
  X,
  Users,
  Lock,
  Crown,
  Info,
  CornerUpLeft,
  Trash2,
  Edit3,
  Share2,
  CheckSquare,
  Square,
  MapPin,
  Pin,
  Bookmark,
} from 'lucide-react';
import {
  Button,
  Input,
  Avatar,
  PresenceIndicator,
  Badge,
  Card,
  Divider,
  EmptyState,
} from '../../../../packages/design-system/src/index.ts';
import { useAuth } from '../../../../src/context/AuthContext.tsx';
import {
  ConversationSummaryItem,
  ConversationType,
  Message,
  MessageType,
  MessageStatus,
  PresenceStatus,
  MediaCategory,
  AttachmentStatus,
  Conversation,
  ConversationMemberRole,
  APPROVED_REACTIONS,
  LiveLocationSession,
} from '../../../../packages/shared-types/src/index.ts';
import { ConversationsModule } from '../../../api/src/modules/conversations/conversations.module.ts';
import { MessagesModule } from '../../../api/src/modules/messages/messages.module.ts';
import { ContactsModule } from '../../../api/src/modules/contacts/contacts.module.ts';
import { MediaModule } from '../../../api/src/modules/media/media.module.ts';
import { RealtimeService } from '../../../api/src/modules/realtime/realtime.service.ts';
import { CreateGroupModal } from './CreateGroupModal.tsx';
import { GroupInfoModal } from './GroupInfoModal.tsx';
import { ForwardMessageModal } from './ForwardMessageModal.tsx';
import { DeleteMessageModal } from './DeleteMessageModal.tsx';
import { MessageDetailsModal } from './MessageDetailsModal.tsx';
import { WebVoiceRoomPanel } from '../calls/WebVoiceRoomPanel.tsx';
import { LocationModule } from '../../../api/src/modules/location/location.module.ts';

interface WebChatViewProps {
  initialTargetUserId?: string;
}

export const WebChatView: React.FC<WebChatViewProps> = ({ initialTargetUserId }) => {
  const { user, tokens } = useAuth();
  const token = tokens?.accessToken;
  const [conversations, setConversations] = useState<ConversationSummaryItem[]>([]);
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const [activeConversationDetail, setActiveConversationDetail] = useState<Conversation | null>(null);
  const [disappearingDuration, setDisappearingDuration] = useState<DisappearingMessageDuration>(DisappearingMessageDuration.OFF);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isNewChatModalOpen, setIsNewChatModalOpen] = useState(false);
  const [isNewGroupModalOpen, setIsNewGroupModalOpen] = useState(false);
  const [isGroupInfoOpen, setIsGroupInfoOpen] = useState(false);
  const [voiceRoomType, setVoiceRoomType] = useState<'voice' | 'video' | null>(null);
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [discoveredUsers, setDiscoveredUsers] = useState<any[]>([]);
  const [isOtherTyping, setIsOtherTyping] = useState(false);
  const [liveLocation, setLiveLocation] = useState<LiveLocationSession | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [otherPresence, setOtherPresence] = useState<{ status: string; lastSeenAt?: string | null }>({
    status: 'offline',
  });

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const socketIdRef = useRef<string>(`web_sock_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`);
  const syncCursorRef = useRef(0);

  const convController = ConversationsModule.getController();
  const msgController = MessagesModule.getController();
  const contactsController = ContactsModule.getController();
  const mediaController = MediaModule.getController();
  const realtime = RealtimeService.getInstance();
  const locationService = LocationModule.getService();

  const startLiveLocation = () => {
    if (!selectedConversationId || !navigator.geolocation || !user?.userId) { setLocationError('Location permission is unavailable.'); return; }
    navigator.geolocation.getCurrentPosition((position) => {
      const result = locationService.start(user.userId, { conversationId: selectedConversationId, durationMinutes: 30, initialLocation: { latitude: position.coords.latitude, longitude: position.coords.longitude, accuracy: position.coords.accuracy } });
      if (result.success && result.session) { setLiveLocation(result.session); setLocationError(null); } else setLocationError(result.error || 'Unable to share location.');
    }, () => setLocationError('Location permission was denied.'));
  };

  const stopLiveLocation = () => { if (liveLocation && user?.userId) { locationService.end(user.userId, liveLocation.id); setLiveLocation(null); } };

  useEffect(() => {
    const started = (payload: { session?: LiveLocationSession }) => { if (payload.session?.conversationId === selectedConversationId && payload.session.ownerId !== user?.userId) setLiveLocation(payload.session); };
    const updated = (payload: { session?: LiveLocationSession }) => { if (payload.session?.id === liveLocation?.id) setLiveLocation(payload.session); };
    const ended = (payload: { sessionId?: string }) => { if (payload.sessionId === liveLocation?.id) setLiveLocation(null); };
    realtime.on('location:started', started); realtime.on('location:updated', updated); realtime.on('location:ended', ended); realtime.on('location:expired', ended);
    return () => { realtime.off('location:started', started); realtime.off('location:updated', updated); realtime.off('location:ended', ended); realtime.off('location:expired', ended); };
  }, [selectedConversationId, user?.userId, liveLocation?.id, realtime]);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePreviewUrl, setFilePreviewUrl] = useState<string | null>(null);
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Step 10: Message Interactions State
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);
  const [editingMessage, setEditingMessage] = useState<Message | null>(null);
  const [forwardingMessage, setForwardingMessage] = useState<Message | null>(null);
  const [deletingMessage, setDeletingMessage] = useState<Message | null>(null);
  const [detailsMessage, setDetailsMessage] = useState<Message | null>(null);
  const [hoveredMessageId, setHoveredMessageId] = useState<string | null>(null);
  const [activeReactionPickerId, setActiveReactionPickerId] = useState<string | null>(null);

  // Step 10: Message Multi-Select State
  const [isSelectionMode, setIsSelectionMode] = useState<boolean>(false);
  const [selectedMessageIds, setSelectedMessageIds] = useState<string[]>([]);

  const authHeader = token ? `Bearer ${token}` : undefined;

  // 1. Establish Realtime Socket Connection
  useEffect(() => {
    if (!authHeader || !user) return;
    const socketId = socketIdRef.current;
    realtime.handleConnection(socketId, authHeader);

    return () => {
      realtime.handleDisconnect(socketId);
    };
  }, [authHeader, user]);

  // 2. Load user conversations
  const loadConversations = async () => {
    if (!authHeader) return;
    setIsLoading(true);
    try {
      const res = await convController.listUserConversations(authHeader);
      if (res.success && res.data) {
        setConversations(res.data.conversations);
        if (!selectedConversationId && res.data.conversations.length > 0) {
          setSelectedConversationId(res.data.conversations[0].id);
        }
      }
    } catch (e) {
      console.error('Failed to load conversations', e);
    } finally {
      setIsLoading(false);
    }
  };

  const loadMessages = async (conversationId: string) => {
    if (!authHeader) return;
    try {
      const sync = await msgController.getSyncChanges(authHeader, syncCursorRef.current);
      if (sync.success && sync.data) syncCursorRef.current = sync.data.nextCursor;
      const res = await msgController.getMessages(authHeader, conversationId);
      if (res.success && res.data) {
        setMessages(res.data.messages);
        scrollToBottom();

        // Mark conversation as read
        await msgController.markAsRead(authHeader, conversationId);
        loadConversations();
      }
    } catch (e) {
      console.error('Failed to load messages', e);
    }
  };

  useEffect(() => {
    loadConversations();
  }, [authHeader]);

  // 3. Handle initial target user if provided
  useEffect(() => {
    if (initialTargetUserId && authHeader) {
      handleStartDirectChat(initialTargetUserId);
    }
  }, [initialTargetUserId, authHeader]);

  // 4. Load messages and conversation details when selected conversation changes & subscribe to room
  useEffect(() => {
    if (!selectedConversationId || !authHeader) {
      setActiveConversationDetail(null);
      setDisappearingDuration(DisappearingMessageDuration.OFF);
      return;
    }
    const socketId = socketIdRef.current;

    // Join conversation room in realtime gateway
    realtime.subscribeToConversationRoom(socketId, selectedConversationId);

    // Fetch detailed conversation representation (members, settings, roles)
    convController.getConversationById(authHeader, selectedConversationId).then((res) => {
      if (res.success && res.data) {
        setActiveConversationDetail(res.data);
        setDisappearingDuration(res.data.disappearingDuration || DisappearingMessageDuration.OFF);
      }
    });

    loadMessages(selectedConversationId);
    setIsOtherTyping(false);

    // Fetch live presence of the other participant
    const currentConv = conversations.find((c) => c.id === selectedConversationId);
    if (currentConv?.otherParticipant?.id) {
      contactsController.getUserPresence(authHeader, currentConv.otherParticipant.id).then((res: any) => {
        if (res.success && res.data) {
          setOtherPresence({ status: res.data.status, lastSeenAt: res.data.lastSeenAt });
        }
      });
    }

    return () => {
      realtime.unsubscribeFromConversationRoom(socketId, selectedConversationId);
    };
  }, [selectedConversationId, authHeader]);

  // 5. Realtime Event Handlers
  useEffect(() => {
    if (!authHeader) return;

    const handleMessageReceived = (event: { message: Message; conversationId: string }) => {
      if (event.conversationId === selectedConversationId) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === event.message.id || (m.clientMessageId && m.clientMessageId === event.message.clientMessageId))) {
            return prev;
          }
          return [...prev, event.message];
        });
        scrollToBottom();

        // Mark incoming message as read if chat is open
        if (event.message.senderId !== user?.userId) {
          msgController.markAsRead(authHeader, selectedConversationId, { upToMessageId: event.message.id });
        }
      }
      loadConversations();
    };

    const handleStatusUpdate = (event: {
      messageId: string;
      conversationId: string;
      status: MessageStatus;
      updatedAt: string;
    }) => {
      if (event.conversationId === selectedConversationId) {
        setMessages((prev) =>
          prev.map((m) => (m.id === event.messageId ? { ...m, status: event.status, updatedAt: event.updatedAt } : m))
        );
      }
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
      if (event.conversationId === selectedConversationId) {
        const idSet = new Set(event.messageIds);
        setMessages((prev) =>
          prev.map((m) => (idSet.has(m.id) ? { ...m, status: event.status, updatedAt: event.updatedAt } : m))
        );
      }
    };

    const handleTypingIndicator = (event: { conversationId: string; userId: string; isTyping: boolean }) => {
      if (event.conversationId === selectedConversationId && event.userId !== user?.userId) {
        setIsOtherTyping(event.isTyping);
      }
    };

    const handlePresenceUpdate = (event: { userId: string; status: string; lastSeenAt: string }) => {
      const selectedConv = conversations.find((c) => c.id === selectedConversationId);
      if (selectedConv?.otherParticipant?.id === event.userId) {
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

    // Group-specific realtime event listeners
    const handleGroupMemberAdded = (event: { conversationId: string }) => {
      loadConversations();
      if (event.conversationId === selectedConversationId) {
        convController.getConversationById(authHeader, selectedConversationId).then((res) => {
          if (res.success && res.data) setActiveConversationDetail(res.data);
        });
      }
    };

    const handleGroupMemberRemoved = (event: { conversationId: string; removedUserId: string }) => {
      loadConversations();
      if (event.conversationId === selectedConversationId) {
        if (event.removedUserId === user?.userId) {
          setSelectedConversationId(null);
          setActiveConversationDetail(null);
        } else {
          convController.getConversationById(authHeader, selectedConversationId).then((res) => {
            if (res.success && res.data) setActiveConversationDetail(res.data);
          });
        }
      }
    };

    const handleGroupMemberLeft = (event: { conversationId: string }) => {
      loadConversations();
      if (event.conversationId === selectedConversationId) {
        convController.getConversationById(authHeader, selectedConversationId).then((res) => {
          if (res.success && res.data) setActiveConversationDetail(res.data);
        });
      }
    };

    const handleGroupRoleUpdated = (event: { conversationId: string }) => {
      loadConversations();
      if (event.conversationId === selectedConversationId) {
        convController.getConversationById(authHeader, selectedConversationId).then((res) => {
          if (res.success && res.data) setActiveConversationDetail(res.data);
        });
      }
    };

    const handleGroupOwnershipTransferred = (event: { conversationId: string }) => {
      loadConversations();
      if (event.conversationId === selectedConversationId) {
        convController.getConversationById(authHeader, selectedConversationId).then((res) => {
          if (res.success && res.data) setActiveConversationDetail(res.data);
        });
      }
    };

    const handleGroupUpdated = (event: { conversationId: string }) => {
      loadConversations();
      if (event.conversationId === selectedConversationId) {
        convController.getConversationById(authHeader, selectedConversationId).then((res) => {
          if (res.success && res.data) setActiveConversationDetail(res.data);
        });
      }
    };

    const handleGroupDisbanded = (event: { conversationId: string }) => {
      loadConversations();
      if (event.conversationId === selectedConversationId) {
        setSelectedConversationId(null);
        setActiveConversationDetail(null);
      }
    };

    // Step 10 Message Interactions Realtime Handlers
    const handleMessageUpdated = (event: {
      messageId: string;
      conversationId: string;
      content: string;
      isEdited: boolean;
      editedAt: string;
      linkPreview?: Message['linkPreview'];
    }) => {
      if (event.conversationId === selectedConversationId) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === event.messageId
              ? { ...m, content: event.content, isEdited: event.isEdited, editedAt: event.editedAt, linkPreview: event.linkPreview }
              : m
          )
        );
      }
    };

    const handleMessageDeleted = (event: {
      messageId: string;
      conversationId: string;
      isDeletedForEveryone: boolean;
      deletedBy: string;
      deletedAt: string;
      deletedFor?: string[];
    }) => {
      if (event.conversationId === selectedConversationId) {
        if (event.isDeletedForEveryone) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === event.messageId
                ? { ...m, isDeleted: true, content: 'This message was deleted', deletedAt: event.deletedAt }
                : m
            )
          );
        } else if (event.deletedBy === user?.userId) {
          setMessages((prev) => prev.filter((m) => m.id !== event.messageId));
        }
      }
    };

    const handleMessageReaction = (event: {
      messageId: string;
      conversationId: string;
      userId: string;
      emoji: string;
      action: 'added' | 'removed' | 'updated';
      reactions: any[];
    }) => {
      if (event.conversationId === selectedConversationId) {
        setMessages((prev) =>
          prev.map((m) => (m.id === event.messageId ? { ...m, reactions: event.reactions } : m))
        );
      }
    };
    const handleMessagePin = (event: { messageId: string; conversationId: string; pinned: boolean; pinnedBy: string; pinnedAt?: string }) => {
      if (event.conversationId === selectedConversationId) setMessages((prev) => prev.map((m) => m.id === event.messageId ? { ...m, isPinned: event.pinned, pinnedBy: event.pinnedBy, pinnedAt: event.pinnedAt } : m));
    };

    const handleMessageForwarded = (event: {
      messageIds: string[];
      sourceConversationId: string;
      targetConversationIds: string[];
      forwardedBy: string;
    }) => {
      if (
        event.sourceConversationId === selectedConversationId ||
        event.targetConversationIds.includes(selectedConversationId || '')
      ) {
        loadMessages(selectedConversationId!);
      }
      loadConversations();
    };

    realtime.on('message:received', handleMessageReceived);
    realtime.on('message:status_update', handleStatusUpdate);
    realtime.on('message:batch_status_update', handleBatchStatusUpdate);
    realtime.on('typing:indicator', handleTypingIndicator);
    realtime.on('presence:update', handlePresenceUpdate);

    realtime.on('group:member_added', handleGroupMemberAdded);
    realtime.on('group:member_removed', handleGroupMemberRemoved);
    realtime.on('group:member_left', handleGroupMemberLeft);
    realtime.on('group:role_updated', handleGroupRoleUpdated);
    realtime.on('group:ownership_transferred', handleGroupOwnershipTransferred);
    realtime.on('group:updated', handleGroupUpdated);
    realtime.on('group:disbanded', handleGroupDisbanded);

    realtime.on('message:updated', handleMessageUpdated);
    realtime.on('message:deleted', handleMessageDeleted);
    realtime.on('message:reaction_updated', handleMessageReaction);
    realtime.on('message:pinned', handleMessagePin);
    realtime.on('message:unpinned', handleMessagePin);
    realtime.on('message:forwarded', handleMessageForwarded);

    return () => {
      realtime.off('message:received', handleMessageReceived);
      realtime.off('message:status_update', handleStatusUpdate);
      realtime.off('message:batch_status_update', handleBatchStatusUpdate);
      realtime.off('typing:indicator', handleTypingIndicator);
      realtime.off('presence:update', handlePresenceUpdate);

      realtime.off('group:member_added', handleGroupMemberAdded);
      realtime.off('group:member_removed', handleGroupMemberRemoved);
      realtime.off('group:member_left', handleGroupMemberLeft);
      realtime.off('group:role_updated', handleGroupRoleUpdated);
      realtime.off('group:ownership_transferred', handleGroupOwnershipTransferred);
      realtime.off('group:updated', handleGroupUpdated);
      realtime.off('group:disbanded', handleGroupDisbanded);

      realtime.off('message:updated', handleMessageUpdated);
      realtime.off('message:deleted', handleMessageDeleted);
      realtime.off('message:reaction_updated', handleMessageReaction);
      realtime.off('message:pinned', handleMessagePin);
      realtime.off('message:unpinned', handleMessagePin);
      realtime.off('message:forwarded', handleMessageForwarded);
    };
  }, [selectedConversationId, authHeader, conversations, user]);

  const scrollToBottom = () => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  };

  const handleStartDirectChat = async (targetUserId: string) => {
    if (!authHeader) return;
    try {
      const res = await convController.createOrGetDirectConversation(authHeader, { targetUserId });
      if (res.success && res.data) {
        setSelectedConversationId(res.data.id);
        setIsNewChatModalOpen(false);
        await loadConversations();
      }
    } catch (e) {
      console.error('Failed to start chat', e);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const text = e.target.value;
    setInputText(text);

    if (!selectedConversationId) return;

    // Send typing: true
    realtime.sendTypingIndicator(socketIdRef.current, selectedConversationId, true);

    // Debounce typing: false
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    typingTimeoutRef.current = setTimeout(() => {
      realtime.sendTypingIndicator(socketIdRef.current, selectedConversationId, false);
    }, 2500);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Check file size (max 50MB)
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
    if ((!clean && !selectedFile) || !selectedConversationId || !authHeader || isSending || isUploadingMedia) return;

    // Handle Editing Mode
    if (editingMessage) {
      if (!clean) return;
      setIsSending(true);
      try {
        const res = await msgController.editMessage(authHeader, selectedConversationId, editingMessage.id, {
          content: clean,
        });
        if (res.success && res.data) {
          setMessages((prev) => prev.map((m) => (m.id === editingMessage.id ? res.data! : m)));
        }
        setEditingMessage(null);
        setInputText('');
      } catch (err) {
        console.error('Failed to edit message', err);
      } finally {
        setIsSending(false);
      }
      return;
    }

    // Stop typing
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    realtime.sendTypingIndicator(socketIdRef.current, selectedConversationId, false);

    setIsSending(true);
    const clientMessageId = `web_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    let attachmentIds: string[] = [];
    const fileToUpload = selectedFile;
    const filePreview = filePreviewUrl;
    const activeReply = replyingTo;

    // Clear file selection and reply banner right away from composer
    setSelectedFile(null);
    setFilePreviewUrl(null);
    setReplyingTo(null);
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
          conversationId: selectedConversationId,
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
          const errMsg = !uploadRes.success && 'error' in uploadRes ? uploadRes.error.message : 'Failed to upload media data';
          throw new Error(errMsg);
        }

        attachmentIds.push(initRes.data.attachmentId);
      }

      setUploadProgress(null);
      setIsUploadingMedia(false);

      // Optimistic message with SENDING status
      const optimisticMsg: Message = {
        id: `opt_${Date.now()}`,
        conversationId: selectedConversationId,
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
        replyToId: activeReply ? activeReply.id : undefined,
        replyTo: activeReply || undefined,
        clientMessageId,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, optimisticMsg]);
      setInputText('');
      scrollToBottom();

      const res = await msgController.sendMessage(authHeader, selectedConversationId, {
        content: clean || (fileToUpload ? fileToUpload.name : undefined),
        type: optimisticMsg.type,
        clientMessageId,
        replyToId: activeReply ? activeReply.id : undefined,
        attachmentIds: attachmentIds.length > 0 ? attachmentIds : undefined,
      });

      if (res.success && res.data) {
        setMessages((prev) =>
          prev.map((m) => (m.clientMessageId === clientMessageId ? res.data! : m))
        );
        scrollToBottom();
        loadConversations();
      }
    } catch (e: any) {
      console.error('Failed to send message or media', e);
      setMessages((prev) =>
        prev.map((m) => (m.clientMessageId === clientMessageId ? { ...m, status: MessageStatus.FAILED } : m))
      );
    } finally {
      setIsSending(false);
      setIsUploadingMedia(false);
      setUploadProgress(null);
    }
  };

  const canEditMessage = (msg: Message) => {
    if (msg.isDeleted) return false;
    if (msg.type !== MessageType.TEXT) return false;
    if (msg.senderId !== user?.userId) return false;
    const isWithin15Minutes = Date.now() - new Date(msg.createdAt).getTime() <= 15 * 60 * 1000;
    return isWithin15Minutes;
  };

  const canDeleteForEveryone = (msg: Message) => {
    if (msg.isDeleted) return false;
    const isAuthor = msg.senderId === user?.userId;
    const isWithin24Hours = Date.now() - new Date(msg.createdAt).getTime() <= 24 * 60 * 60 * 1000;
    if (isAuthor && isWithin24Hours) return true;

    if (selectedConversation?.type === ConversationType.GROUP && activeConversationDetail) {
      const myMember = activeConversationDetail.members?.find((m) => m.userId === user?.userId);
      if (
        myMember &&
        (myMember.role === ConversationMemberRole.ADMIN || myMember.role === ConversationMemberRole.OWNER)
      ) {
        return true;
      }
    }
    return false;
  };

  const handleReact = async (messageId: string, emoji: string) => {
    if (!authHeader || !selectedConversationId) return;
    try {
      const res = await msgController.reactToMessage(authHeader, selectedConversationId, messageId, { emoji });
      if (res.success && res.data) {
        setMessages((prev) =>
          prev.map((m) => (m.id === messageId ? { ...m, reactions: res.data!.reactions } : m))
        );
      }
    } catch (err) {
      console.error('Failed to toggle reaction', err);
    }
  };

  const handleDeleteMessage = async (deleteFor: 'self' | 'everyone') => {
    if (!authHeader || !selectedConversationId || !deletingMessage) return;
    const res = await msgController.deleteMessage(
      authHeader,
      selectedConversationId,
      deletingMessage.id,
      { deleteFor }
    );
    if (!res.success) {
      const errMsg = !res.success && 'error' in res ? res.error.message : 'Failed to delete message';
      throw new Error(errMsg);
    }

    if (deleteFor === 'self') {
      setMessages((prev) => prev.filter((m) => m.id !== deletingMessage.id));
    } else {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === deletingMessage.id
            ? { ...m, isDeleted: true, content: 'This message was deleted' }
            : m
        )
      );
    }
  };

  const handlePinMessage = async (message: Message) => {
    if (!authHeader || !selectedConversationId) return;
    const res = await msgController.pinMessage(authHeader, selectedConversationId, message.id, !message.isPinned);
    if (res.success && res.data) setMessages((prev) => prev.map((m) => m.id === message.id ? { ...m, isPinned: res.data!.pinned, pinnedAt: res.data!.pinnedAt, pinnedBy: res.data!.pinnedBy } : m));
  };

  const handleSaveMessage = async (message: Message) => {
    if (!authHeader || !selectedConversationId) return;
    if (message.isSaved) {
      const res = await msgController.unsaveMessage(authHeader, message.id);
      if (res.success) setMessages((prev) => prev.map((m) => m.id === message.id ? { ...m, isSaved: false } : m));
      return;
    }
    const res = await msgController.saveMessage(authHeader, selectedConversationId, message.id);
    if (res.success) setMessages((prev) => prev.map((m) => m.id === message.id ? { ...m, isSaved: true } : m));
  };

  const handleForwardMessage = async (targetConversationIds: string[]) => {
    if (!authHeader || !selectedConversationId) return;
    const idsToForward =
      selectedMessageIds.length > 0 && selectedMessageIds.includes(forwardingMessage?.id || '')
        ? selectedMessageIds
        : forwardingMessage
        ? [forwardingMessage.id]
        : [];

    for (const msgId of idsToForward) {
      const res = await msgController.forwardMessage(
        authHeader,
        selectedConversationId,
        msgId,
        { targetConversationIds }
      );
      if (!res.success) {
        const errMsg = !res.success && 'error' in res ? res.error.message : 'Failed to forward message';
        throw new Error(errMsg);
      }
    }
    loadConversations();
    handleClearSelection();
  };

  // Step 10 Multi-Select Helpers
  const toggleSelectMessage = (messageId: string) => {
    setSelectedMessageIds((prev) =>
      prev.includes(messageId) ? prev.filter((id) => id !== messageId) : [...prev, messageId]
    );
  };

  const handleStartSelection = (initialMessageId?: string) => {
    setIsSelectionMode(true);
    if (initialMessageId) {
      setSelectedMessageIds([initialMessageId]);
    } else {
      setSelectedMessageIds([]);
    }
  };

  const handleClearSelection = () => {
    setIsSelectionMode(false);
    setSelectedMessageIds([]);
  };

  const handleSelectAll = () => {
    const selectable = messages.filter((m) => !m.isDeleted).map((m) => m.id);
    setSelectedMessageIds(selectable);
  };

  const handleBatchDelete = async () => {
    if (!authHeader || !selectedConversationId || selectedMessageIds.length === 0) return;
    const targetIds = [...selectedMessageIds];
    for (const msgId of targetIds) {
      try {
        await msgController.deleteMessage(authHeader, selectedConversationId, msgId, { deleteFor: 'self' });
      } catch (err) {
        console.error('Failed to delete message in batch', msgId, err);
      }
    }
    setMessages((prev) => prev.filter((m) => !targetIds.includes(m.id)));
    handleClearSelection();
  };

  const handleBatchForward = () => {
    if (selectedMessageIds.length === 0) return;
    const firstMsg = messages.find((m) => m.id === selectedMessageIds[0]);
    if (firstMsg) {
      setForwardingMessage(firstMsg);
    }
  };

  // Search users for new conversation modal
  useEffect(() => {
    if (!userSearchQuery.trim() || !authHeader) {
      setDiscoveredUsers([]);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const res = await contactsController.searchUsers(authHeader, userSearchQuery);
        if (res.success && res.data) {
          setDiscoveredUsers(res.data.users);
        }
      } catch (e) {
        console.error('Error searching contacts', e);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [userSearchQuery, authHeader]);

  const selectedConversation = conversations.find((c) => c.id === selectedConversationId);

  const filteredConversations = conversations.filter((c) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      c.title.toLowerCase().includes(q) ||
      (c.lastMessage?.content && c.lastMessage.content.toLowerCase().includes(q))
    );
  });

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

  const isOnline = otherPresence.status === 'online';

  const callerMember = activeConversationDetail?.members?.find((m) => m.userId === user?.userId);
  const isCallerAdminOrOwner =
    callerMember?.role === ConversationMemberRole.OWNER || callerMember?.role === ConversationMemberRole.ADMIN;
  const isPostingRestricted =
    activeConversationDetail?.type === ConversationType.GROUP &&
    Boolean(activeConversationDetail?.settings?.onlyAdminsCanPost) &&
    !isCallerAdminOrOwner;

  const startVoiceRoom = (type: 'voice' | 'video') => {
    if (selectedConversation.type === ConversationType.GROUP) setVoiceRoomType(type);
    else alert(`${type === 'video' ? 'Video' : 'Voice'} call engine connected to WebRTC bridge.`);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 h-[calc(100vh-140px)] min-h-[580px]">
      {/* Left Column: Conversations List */}
      <div className="lg:col-span-1 flex flex-col rounded-xl bg-[#161E1A] border border-[#24322B] overflow-hidden">
        {/* Header & Search */}
        <div className="p-3.5 border-b border-[#24322B] space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#D4AF37]" />
              Conversations
            </h2>
            <div className="flex items-center gap-1.5">
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Users className="w-3.5 h-3.5" />}
                onClick={() => setIsNewGroupModalOpen(true)}
              >
                New Group
              </Button>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Plus className="w-3.5 h-3.5" />}
                onClick={() => setIsNewChatModalOpen(true)}
              >
                New Chat
              </Button>
            </div>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#9AAFA5] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search conversations..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#0F1411] text-white placeholder-[#677E73] rounded-lg border border-[#24322B] focus:outline-none focus:border-[#D4AF37]"
            />
          </div>
        </div>

        {/* Conversation List */}
        <div className="flex-1 overflow-y-auto divide-y divide-[#24322B]/50">
          {filteredConversations.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <MessageSquare className="w-8 h-8 text-[#677E73] mx-auto" />
              <p className="text-xs text-[#9AAFA5]">No conversations found</p>
              <p className="text-[11px] text-[#677E73]">
                Click "New Chat" or "New Group" to begin messaging.
              </p>
            </div>
          ) : (
            filteredConversations.map((conv) => {
              const isSelected = conv.id === selectedConversationId;
              const hasUnread = conv.unreadCount > 0;
              const isGroup = conv.type === ConversationType.GROUP;
              const lastTime = conv.lastMessage
                ? new Date(conv.lastMessage.createdAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : new Date(conv.createdAt).toLocaleDateString([], {
                    month: 'short',
                    day: 'numeric',
                  });

              return (
                <button
                  key={conv.id}
                  onClick={() => setSelectedConversationId(conv.id)}
                  className={`w-full text-left p-3 transition-colors flex items-center gap-3 ${
                    isSelected
                      ? 'bg-[#0F5A38]/20 border-l-4 border-l-[#D4AF37]'
                      : 'hover:bg-[#0F1411]/60'
                  }`}
                >
                  <div className="relative flex-shrink-0">
                    <Avatar
                      name={conv.title}
                      size="md"
                      status={!isGroup && conv.otherParticipant?.presenceStatus === 'online' ? 'online' : 'offline'}
                    />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-0.5">
                      <span className="text-xs font-semibold text-white truncate max-w-[140px] flex items-center gap-1.5">
                        {isGroup && (
                          <Users className="w-3.5 h-3.5 text-[#D4AF37] flex-shrink-0" />
                        )}
                        <span className="truncate">{conv.title}</span>
                      </span>
                      <span className="text-[10px] font-mono text-[#677E73]">{lastTime}</span>
                    </div>

                    <div className="flex items-center justify-between">
                      <p className="text-[11.5px] text-[#9AAFA5] truncate max-w-[160px] flex items-center gap-1">
                        {conv.lastMessage?.senderId === user?.userId && conv.lastMessage?.status && (
                          <span>{renderReceiptIcon(conv.lastMessage.status)}</span>
                        )}
                        <span>{conv.lastMessage ? conv.lastMessage.content : isGroup ? 'Group created' : 'No messages yet'}</span>
                      </p>
                      {hasUnread && (
                        <span className="text-[10px] font-mono bg-[#D4AF37] text-[#141D18] font-bold px-1.5 py-0.2 rounded-full">
                          {conv.unreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right Column: Active Conversation View */}
      <div className="lg:col-span-2 flex flex-col rounded-xl bg-[#161E1A] border border-[#24322B] overflow-hidden">
        {selectedConversation ? (
          <>
            {voiceRoomType && selectedConversation.type === ConversationType.GROUP && (
              <WebVoiceRoomPanel
                conversationId={selectedConversation.id}
                currentUserId={user?.userId || ''}
                type={voiceRoomType}
                title={selectedConversation.title}
                onClose={() => setVoiceRoomType(null)}
              />
            )}
            {/* Multi-Select Action Bar (Step 10) */}
            {isSelectionMode ? (
              <div className="p-3.5 border-b border-[#D4AF37]/30 bg-[#161E1A] flex items-center justify-between animate-fade-in">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleClearSelection}
                    className="p-1.5 rounded-lg text-[#9AAFA5] hover:text-white hover:bg-[#24322B] transition-colors"
                    title="Exit Selection"
                  >
                    <X className="w-5 h-5" />
                  </button>
                  <span className="text-sm font-semibold text-white">
                    {selectedMessageIds.length} selected
                  </span>
                  <button
                    type="button"
                    onClick={handleSelectAll}
                    className="text-xs text-[#D4AF37] hover:underline font-medium ml-2"
                  >
                    Select All
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<Share2 className="w-3.5 h-3.5" />}
                    onClick={handleBatchForward}
                    disabled={selectedMessageIds.length === 0}
                  >
                    Forward ({selectedMessageIds.length})
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                    onClick={handleBatchDelete}
                    disabled={selectedMessageIds.length === 0}
                  >
                    Delete ({selectedMessageIds.length})
                  </Button>
                </div>
              </div>
            ) : (
              /* Conversation Header */
              <div className="p-3.5 border-b border-[#24322B] bg-[#0F1411]/70 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Avatar
                    name={selectedConversation.title}
                    size="md"
                    status={selectedConversation.type === ConversationType.GROUP ? undefined : isOnline ? 'online' : 'offline'}
                  />
                  <div>
                    <div className="text-sm font-bold text-white flex items-center gap-2">
                      {selectedConversation.title}
                      {selectedConversation.type === ConversationType.GROUP ? (
                        <Badge variant="primary" size="sm">Group</Badge>
                      ) : selectedConversation.otherParticipant?.isVerified ? (
                        <Badge variant="primary" size="sm">Verified</Badge>
                      ) : null}
                    </div>
                    {selectedConversation.type === ConversationType.GROUP ? (
                      <div className="text-[11px] text-[#9AAFA5] flex items-center gap-2">
                        <span>{activeConversationDetail?.members?.length || selectedConversation.memberCount || 0} members</span>
                        {activeConversationDetail?.settings?.onlyAdminsCanPost && (
                          <span className="text-[10px] text-[#D4AF37] flex items-center gap-1 font-medium">
                            • <Lock className="w-2.5 h-2.5" /> Admin Only
                          </span>
                        )}
                      </div>
                    ) : isOtherTyping ? (
                      <div className="text-[11px] text-[#D4AF37] italic flex items-center gap-1 font-medium">
                        <span className="flex gap-0.5">
                          <span className="w-1 h-1 bg-[#D4AF37] rounded-full animate-bounce" />
                          <span className="w-1 h-1 bg-[#D4AF37] rounded-full animate-bounce [animation-delay:0.15s]" />
                          <span className="w-1 h-1 bg-[#D4AF37] rounded-full animate-bounce [animation-delay:0.3s]" />
                        </span>
                        typing...
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-[#9AAFA5]">
                          @{selectedConversation.otherParticipant?.handle || 'user'}
                        </span>
                        <span className="text-[11px] text-[#677E73]">•</span>
                        <PresenceIndicator
                          status={isOnline ? 'online' : 'offline'}
                          showLabel
                        />
                        {!isOnline && otherPresence.lastSeenAt && (
                          <span className="text-[10px] text-[#677E73]">
                            (Last seen {new Date(otherPresence.lastSeenAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<CheckSquare className="w-3.5 h-3.5" />}
                    onClick={() => handleStartSelection()}
                  >
                    Select
                  </Button>
                  {selectedConversation.type === ConversationType.GROUP && (
                    <Button
                      variant="secondary"
                      size="sm"
                      leftIcon={<Users className="w-3.5 h-3.5" />}
                      onClick={() => setIsGroupInfoOpen(true)}
                    >
                      Group Info
                    </Button>
                  )}
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<Phone className="w-3.5 h-3.5" />}
                    onClick={() => startVoiceRoom('voice')}
                  >
                    Call
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<Video className="w-3.5 h-3.5" />}
                    onClick={() => startVoiceRoom('video')}
                  >
                    Video
                  </Button>
                </div>
              </div>
            )}

            {/* Message History Timeline */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#0F1411]/30">
              {messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center space-y-2 py-12">
                  <div className="w-12 h-12 rounded-full bg-[#161E1A] border border-[#24322B] flex items-center justify-center text-[#D4AF37]">
                    <MessageSquare className="w-6 h-6" />
                  </div>
                  <h3 className="text-sm font-semibold text-white">No messages yet</h3>
                  <p className="text-xs text-[#9AAFA5] max-w-xs">
                    Send a message below to start a secure 1-to-1 conversation with{' '}
                    {selectedConversation.title}.
                  </p>
                </div>
              ) : (
                messages.map((msg) => {
                  const isMe = msg.senderId === user?.userId;
                  const time = new Date(msg.createdAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  });
                  const isEditable = canEditMessage(msg);
                  const isDeleted = msg.isDeleted;

                  return (
                    <div
                      key={msg.id}
                      id={`msg-${msg.id}`}
                      onMouseEnter={() => setHoveredMessageId(msg.id)}
                      onMouseLeave={() => setHoveredMessageId(null)}
                      onClick={isSelectionMode ? () => toggleSelectMessage(msg.id) : undefined}
                      className={`relative group flex items-center ${
                        isMe ? 'justify-end' : 'justify-start'
                      } my-1 gap-2 ${isSelectionMode ? 'cursor-pointer' : ''}`}
                    >
                      {/* Selection Checkbox */}
                      {isSelectionMode && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleSelectMessage(msg.id);
                          }}
                          className="p-1 text-[#9AAFA5] hover:text-white"
                        >
                          {selectedMessageIds.includes(msg.id) ? (
                            <CheckSquare className="w-5 h-5 text-[#419E70]" />
                          ) : (
                            <Square className="w-5 h-5 text-[#677E73]" />
                          )}
                        </button>
                      )}

                      {/* Floating Action Toolbar on Hover */}
                      {hoveredMessageId === msg.id && !isDeleted && !isSelectionMode && (
                        <div
                          className={`absolute -top-3.5 z-20 flex items-center gap-0.5 bg-[#161E1A] border border-[#24322B] rounded-full px-1.5 py-0.5 shadow-xl animate-fade-in ${
                            isMe ? 'right-2' : 'left-2'
                          }`}
                        >
                          {/* Quick Reaction Emojis */}
                          <div className="flex items-center gap-0.5 pr-1 border-r border-[#24322B]">
                            {APPROVED_REACTIONS.map((emoji) => (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => handleReact(msg.id, emoji)}
                                className="w-5 h-5 rounded-full hover:bg-[#24322B] flex items-center justify-center text-[11px] transition-transform hover:scale-125"
                                title={`React with ${emoji}`}
                              >
                                {emoji}
                              </button>
                            ))}
                          </div>

                          {/* Reply */}
                          <button
                            type="button"
                            onClick={() => {
                              setReplyingTo(msg);
                              setEditingMessage(null);
                            }}
                            className="p-1 rounded-full text-[#9AAFA5] hover:text-white hover:bg-[#24322B] transition-colors"
                            title="Reply"
                          >
                            <CornerUpLeft className="w-3.5 h-3.5" />
                          </button>

                          {/* Forward */}
                          <button
                            type="button"
                            onClick={() => setForwardingMessage(msg)}
                            className="p-1 rounded-full text-[#9AAFA5] hover:text-white hover:bg-[#24322B] transition-colors"
                            title="Forward"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                          </button>

                          {/* Select */}
                          <button
                            type="button"
                            onClick={() => handleStartSelection(msg.id)}
                            className="p-1 rounded-full text-[#9AAFA5] hover:text-white hover:bg-[#24322B] transition-colors"
                            title="Select message"
                          >
                            <CheckSquare className="w-3.5 h-3.5" />
                          </button>

                          {/* Edit (if author & text & <=15 min) */}
                          {isEditable && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMessage(msg);
                                setInputText(msg.content);
                                setReplyingTo(null);
                              }}
                              className="p-1 rounded-full text-[#9AAFA5] hover:text-[#D4AF37] hover:bg-[#24322B] transition-colors"
                              title="Edit message (15m limit)"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {/* Info */}
                          <button
                            type="button"
                            onClick={() => setDetailsMessage(msg)}
                            className="p-1 rounded-full text-[#9AAFA5] hover:text-white hover:bg-[#24322B] transition-colors"
                            title="Message Info"
                          >
                            <Info className="w-3.5 h-3.5" />
                          </button>

                          <button type="button" onClick={() => handlePinMessage(msg)} className="p-1 rounded-full text-[#9AAFA5] hover:text-[#D4AF37] hover:bg-[#24322B] transition-colors" title={msg.isPinned ? 'Unpin message' : 'Pin message'}>
                            <Pin className={`w-3.5 h-3.5 ${msg.isPinned ? 'fill-current text-[#D4AF37]' : ''}`} />
                          </button>

                          <button type="button" onClick={() => handleSaveMessage(msg)} className="p-1 rounded-full text-[#9AAFA5] hover:text-[#D4AF37] hover:bg-[#24322B] transition-colors" title={msg.isSaved ? 'Unsave message' : 'Save message'}>
                            <Bookmark className={`w-3.5 h-3.5 ${msg.isSaved ? 'fill-current text-[#D4AF37]' : ''}`} />
                          </button>

                          {/* Delete */}
                          <button
                            type="button"
                            onClick={() => setDeletingMessage(msg)}
                            className="p-1 rounded-full text-[#9AAFA5] hover:text-red-400 hover:bg-[#24322B] transition-colors"
                            title="Delete message"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}

                      <div
                        className={`max-w-[75%] rounded-2xl px-3.5 py-2.5 shadow-sm space-y-1.5 ${
                          isMe
                            ? 'bg-[#0F5A38] text-white rounded-br-sm border border-[#419E70]/30'
                            : 'bg-[#161E1A] text-[#F0F4F2] rounded-bl-sm border border-[#24322B]'
                        } ${isDeleted ? 'opacity-70 bg-[#161E1A]/80 border-dashed' : ''}`}
                      >
                        {/* Forwarded Header Indicator */}
                        {msg.isPinned && !isDeleted && <div className="flex items-center gap-1 text-[10px] text-[#D4AF37]"><Pin className="w-3 h-3 fill-current" /><span>Pinned</span></div>}
                        {msg.isForwarded && !isDeleted && (
                          <div className="flex items-center gap-1 text-[11px] text-[#D4AF37] italic font-medium">
                            <Share2 className="w-3 h-3" />
                            <span>Forwarded</span>
                          </div>
                        )}

                        {/* Quoted / Reply Preview Block */}
                        {(msg.replyTo || msg.replyToId) && !isDeleted && (
                          <div
                            onClick={() => {
                              const targetId = msg.replyTo?.id || msg.replyToId;
                              if (targetId) {
                                document.getElementById(`msg-${targetId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                              }
                            }}
                            className="mb-1.5 p-2 rounded-lg bg-black/25 border-l-4 border-[#D4AF37] cursor-pointer hover:bg-black/35 transition-colors text-left"
                          >
                            <p className="text-[10px] font-semibold text-[#D4AF37] truncate">
                              {msg.replyTo?.senderId === user?.userId
                                ? 'You'
                                : selectedConversation.type === ConversationType.GROUP
                                ? activeConversationDetail?.members?.find((m) => m.userId === msg.replyTo?.senderId)?.displayName || 'Member'
                                : selectedConversation.title}
                            </p>
                            <p className="text-[11px] text-white/80 truncate">
                              {msg.replyTo?.content || (msg.replyTo?.type !== MessageType.TEXT ? '[Media attachment]' : 'Original message')}
                            </p>
                          </div>
                        )}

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
                                      className="max-h-60 max-w-full rounded-lg object-contain cursor-pointer"
                                      onClick={() => window.open(att.url, '_blank')}
                                    />
                                  ) : isVideo ? (
                                    <video src={att.url} controls className="max-h-60 max-w-full rounded-lg" />
                                  ) : isAudio ? (
                                    <audio src={att.url} controls className="w-full max-w-xs my-1" />
                                  ) : (
                                    <a
                                      href={att.url}
                                      download={att.fileName}
                                      className="flex items-center gap-2 p-2 rounded-lg bg-black/30 hover:bg-black/40 transition-colors text-xs"
                                    >
                                      <FileText className="w-4 h-4 text-[#D4AF37] shrink-0" />
                                      <div className="flex-1 min-w-0">
                                        <p className="font-medium truncate text-[12px]">{att.fileName}</p>
                                        <p className="text-[10px] text-white/60">
                                          {(att.fileSize / 1024).toFixed(1)} KB
                                        </p>
                                      </div>
                                      <Download className="w-3.5 h-3.5 text-white/80 shrink-0" />
                                    </a>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* Message text or Tombstone */}
                        {isDeleted ? (
                          <p className="text-[12px] italic text-white/50 flex items-center gap-1.5 py-0.5">
                            <Ban className="w-3.5 h-3.5 text-white/40" />
                            <span>This message was deleted</span>
                          </p>
                        ) : (
                          msg.content && (
                            <p className="text-[13px] leading-relaxed break-words whitespace-pre-wrap">
                              {msg.content}
                            </p>
                          )
                        )}
                        {msg.linkPreview && msg.linkPreview.status === 'ready' && !isDeleted && (
                          <div className="mt-2 rounded-lg border border-[#2C4035] bg-[#0F1411]/60 p-2.5">
                            <div className="text-[10px] uppercase tracking-wide text-[#D4AF37]">{msg.linkPreview.siteName || msg.linkPreview.domain}</div>
                            {msg.linkPreview.title && <div className="mt-1 text-xs font-semibold text-white">{msg.linkPreview.title}</div>}
                            {msg.linkPreview.description && <div className="mt-1 text-[11px] text-[#9AAFA5]">{msg.linkPreview.description}</div>}
                          </div>
                        )}
                        {msg.poll && !isDeleted && (
                          <div className="mt-2 rounded-lg border border-[#2C4035] bg-[#0F1411]/60 p-2.5">
                            <div className="text-xs font-semibold text-white">{msg.poll.question}</div>
                            <div className="mt-2 space-y-1">{msg.poll.options.map((option) => <button key={option.id} type="button" className="w-full rounded border border-[#24322B] px-2 py-1 text-left text-[11px] text-[#D2E8DD]">{option.text}</button>)}</div>
                          </div>
                        )}

                        {/* Timestamp, Edited Badge & Status Receipt */}
                        <div
                          className={`flex items-center gap-1.5 text-[10px] ${
                            isMe ? 'justify-end text-[#A5D2BC]' : 'justify-start text-[#677E73]'
                          }`}
                        >
                          {msg.isEdited && !isDeleted && (
                            <span className="italic text-[10px] text-[#D4AF37]">(edited)</span>
                          )}
                          <span>{time}</span>
                          {isMe && !isDeleted && <span>{renderReceiptIcon(msg.status)}</span>}
                        </div>

                        {/* Emoji Reaction Chips Row */}
                        {!isDeleted && msg.reactions && msg.reactions.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1 pt-1 border-t border-white/10">
                            {Object.entries(
                              msg.reactions.reduce((acc, r) => {
                                acc[r.emoji] = (acc[r.emoji] || 0) + 1;
                                return acc;
                              }, {} as Record<string, number>)
                            ).map(([emoji, count]) => {
                              const hasReacted = msg.reactions?.some(
                                (r) => r.userId === user?.userId && r.emoji === emoji
                              );
                              return (
                                <button
                                  key={emoji}
                                  type="button"
                                  onClick={() => handleReact(msg.id, emoji)}
                                  className={`px-2 py-0.5 rounded-full text-xs flex items-center gap-1 transition-all ${
                                    hasReacted
                                      ? 'bg-[#D4AF37]/30 border border-[#D4AF37] text-white font-bold scale-105'
                                      : 'bg-black/30 border border-[#24322B] text-white/80 hover:bg-black/50'
                                  }`}
                                  title={`${count} reaction(s)`}
                                >
                                  <span>{emoji}</span>
                                  <span className="text-[10px]">{count}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}

              {/* Typing indicator bubble */}
              {isOtherTyping && (
                <div className="flex justify-start">
                  <div className="bg-[#161E1A] text-[#9AAFA5] border border-[#24322B] px-3.5 py-2 rounded-2xl rounded-bl-none text-xs flex items-center gap-2 shadow-sm">
                    <span className="italic text-[12px]">{selectedConversation.title} is typing</span>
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

            {/* Composer Input Area (Anti-Zero-Width Guaranteed) */}
            <div className="border-t border-[#24322B] bg-[#0F1411]/80">
              {isPostingRestricted ? (
                <div className="p-4 flex items-center justify-center gap-2 text-xs text-[#9AAFA5] bg-[#161E1A]/40">
                  <Lock className="w-4 h-4 text-[#D4AF37]" />
                  <span>Only administrators can send messages to this group.</span>
                </div>
              ) : (
                <>
                  {/* Replying To Banner */}
                  {replyingTo && (
                    <div className="px-3.5 py-2 bg-[#161E1A] border-b border-[#24322B] flex items-center justify-between">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-6 h-6 rounded-md bg-[#0F5A38]/40 border border-[#0F5A38] flex items-center justify-center text-[#D4AF37] shrink-0">
                          <CornerUpLeft className="w-3.5 h-3.5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold text-[#D4AF37] leading-tight">
                            Replying to {replyingTo.senderId === user?.userId ? 'yourself' : selectedConversation.title}
                          </p>
                          <p className="text-xs text-[#9AAFA5] truncate max-w-[300px]">
                            {replyingTo.content || (replyingTo.attachments?.length ? '[Attachment]' : 'Original message')}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setReplyingTo(null)}
                        className="p-1 rounded-full text-[#9AAFA5] hover:text-white hover:bg-[#24322B]"
                        title="Cancel reply"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  {/* Editing Message Banner */}
                  {editingMessage && (
                    <div className="px-3.5 py-2 bg-[#D4AF37]/10 border-b border-[#D4AF37]/30 flex items-center justify-between">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-6 h-6 rounded-md bg-[#D4AF37]/20 border border-[#D4AF37]/40 flex items-center justify-center text-[#D4AF37] shrink-0">
                          <Edit3 className="w-3.5 h-3.5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold text-[#D4AF37] leading-tight">
                            Editing message
                          </p>
                          <p className="text-xs text-[#9AAFA5] truncate max-w-[300px]">
                            {editingMessage.content}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMessage(null);
                          setInputText('');
                        }}
                        className="p-1 rounded-full text-[#9AAFA5] hover:text-white hover:bg-[#24322B]"
                        title="Cancel edit"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  {/* Selected File / Upload Preview Bar */}
                  {selectedFile && (
                    <div className="px-3 py-2 bg-[#161E1A]/80 border-b border-[#24322B] flex items-center justify-between">
                      <div className="flex items-center gap-2 min-w-0">
                        {filePreviewUrl ? (
                          <img
                            src={filePreviewUrl}
                            alt="Preview"
                            className="w-10 h-10 rounded-lg object-cover border border-[#24322B]"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-lg bg-[#24322B] flex items-center justify-center text-[#D4AF37]">
                            <FileText className="w-5 h-5" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs text-white font-medium truncate max-w-[200px]">{selectedFile.name}</p>
                          <p className="text-[10px] text-[#9AAFA5]">{(selectedFile.size / 1024).toFixed(1)} KB</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleClearSelectedFile}
                        className="p-1 rounded-full text-[#9AAFA5] hover:text-white hover:bg-[#24322B]"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  {/* Uploading progress indicator */}
                  {isUploadingMedia && (
                    <div className="px-3 py-1.5 bg-[#0F5A38]/30 border-b border-[#419E70]/30 flex items-center gap-2 text-xs text-[#A5D2BC]">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>{uploadProgress || 'Uploading media...'}</span>
                    </div>
                  )}

                  <form
                    onSubmit={handleSendMessage}
                    className="p-3 flex items-center gap-2 min-h-[56px] w-full"
                  >
                    {liveLocation && <div className="absolute -translate-y-14 left-3 right-3 flex items-center justify-between rounded-xl border border-[#D4AF37]/40 bg-[#161E1A] px-3 py-2 text-xs"><span className="flex items-center gap-2 text-[#D2E8DD]"><MapPin className="h-4 w-4 text-[#D4AF37]" />Live location active</span><button type="button" onClick={stopLiveLocation} className="text-[#FCA5A5]">Stop</button></div>}
                    {locationError && <span className="text-[10px] text-[#FCA5A5]">{locationError}</span>}
                    <button type="button" onClick={startLiveLocation} className="p-2 text-[#9AAFA5] hover:text-[#D4AF37] rounded-lg hover:bg-[#161E1A]" title="Share live location"><MapPin className="w-4 h-4" /></button>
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
                      className="p-2 text-[#9AAFA5] hover:text-[#D4AF37] rounded-lg hover:bg-[#161E1A] transition-colors"
                      title="Attach file (images, video, audio, docs)"
                      disabled={Boolean(editingMessage)}
                    >
                      <Paperclip className="w-4 h-4" />
                    </button>

                    <div className="flex-1 relative min-w-0">
                      <input
                        type="text"
                        value={inputText}
                        onChange={handleInputChange}
                        placeholder={
                          editingMessage
                            ? 'Edit message content...'
                            : selectedFile
                            ? 'Add a caption...'
                            : `Message ${selectedConversation.title}...`
                        }
                        maxLength={4000}
                        className="w-full px-3.5 py-2 text-xs bg-[#161E1A] text-white placeholder-[#677E73] rounded-xl border border-[#24322B] focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>

                    <Button
                      type="submit"
                      variant="primary"
                      size="md"
                      disabled={(!inputText.trim() && !selectedFile) || isSending || isUploadingMedia}
                      rightIcon={
                        isUploadingMedia || isSending ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : editingMessage ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )
                      }
                    >
                      {isUploadingMedia ? 'Uploading' : editingMessage ? 'Save' : 'Send'}
                    </Button>
                  </form>
                </>
              )}
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <EmptyState
              title="No Conversation Selected"
              description="Choose a conversation from the sidebar or click 'New Chat' to start messaging."
              actionLabel="Start New Chat"
              onAction={() => setIsNewChatModalOpen(true)}
            />
          </div>
        )}
      </div>

      {/* New Chat Modal */}
      {isNewChatModalOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-[#161E1A] border border-[#24322B] rounded-xl w-full max-w-md p-5 space-y-4 shadow-2xl animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-[#24322B]">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-[#D4AF37]" />
                Start New Conversation
              </h3>
              <button
                onClick={() => setIsNewChatModalOpen(false)}
                className="text-[#9AAFA5] hover:text-white text-sm"
              >
                ✕
              </button>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-[#9AAFA5] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={userSearchQuery}
                onChange={(e) => setUserSearchQuery(e.target.value)}
                placeholder="Search user by name, @handle, or phone..."
                autoFocus
                className="w-full pl-9 pr-3 py-2 text-xs bg-[#0F1411] text-white placeholder-[#677E73] rounded-lg border border-[#24322B] focus:outline-none focus:border-[#D4AF37]"
              />
            </div>

            <div className="max-h-60 overflow-y-auto divide-y divide-[#24322B]/40">
              {discoveredUsers.length === 0 ? (
                <div className="py-8 text-center text-[#9AAFA5] text-xs">
                  {userSearchQuery ? 'No discoverable users found.' : 'Search for a contact to begin.'}
                </div>
              ) : (
                discoveredUsers.map((u) => (
                  <div
                    key={u.id}
                    onClick={() => handleStartDirectChat(u.id)}
                    className="p-2.5 flex items-center justify-between hover:bg-[#0F1411] rounded-lg cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <Avatar name={u.fullName} size="md" />
                      <div>
                        <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                          {u.fullName}
                          {u.isVerified && (
                            <Badge variant="primary" size="sm">Verified</Badge>
                          )}
                        </div>
                        <div className="text-[11px] text-[#9AAFA5]">@{u.handle}</div>
                      </div>
                    </div>
                    <Button variant="primary" size="sm">
                      Message
                    </Button>
                  </div>
                ))
              )}
            </div>

            <div className="pt-2 border-t border-[#24322B] flex justify-end">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsNewChatModalOpen(false)}
              >
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Create Group Modal */}
      <CreateGroupModal
        isOpen={isNewGroupModalOpen}
        onClose={() => setIsNewGroupModalOpen(false)}
        currentUserId={user?.userId || ''}
        authHeader={authHeader}
        onGroupCreated={(newConv) => {
          loadConversations();
          setSelectedConversationId(newConv.id);
          setActiveConversationDetail(newConv);
        }}
      />

      {/* Group Info Modal */}
      {isGroupInfoOpen && activeConversationDetail && (
        <GroupInfoModal
          isOpen={isGroupInfoOpen}
          onClose={() => setIsGroupInfoOpen(false)}
          conversation={activeConversationDetail}
          currentUserId={user?.userId || ''}
          authHeader={authHeader}
          onConversationUpdated={(updated) => {
            setActiveConversationDetail(updated);
            loadConversations();
          }}
          onLeftOrDisbanded={() => {
            setSelectedConversationId(null);
            setActiveConversationDetail(null);
            loadConversations();
          }}
        />
      )}

      {/* Step 10: Forward Message Modal */}
      {forwardingMessage && (
        <ForwardMessageModal
          isOpen={Boolean(forwardingMessage)}
          onClose={() => setForwardingMessage(null)}
          conversations={conversations}
          currentConversationId={selectedConversationId || ''}
          onForward={handleForwardMessage}
        />
      )}

      {/* Step 10: Delete Message Modal */}
      {deletingMessage && (
        <DeleteMessageModal
          isOpen={Boolean(deletingMessage)}
          onClose={() => setDeletingMessage(null)}
          canDeleteForEveryone={canDeleteForEveryone(deletingMessage)}
          onDelete={handleDeleteMessage}
        />
      )}

      {/* Step 10: Message Details Modal */}
      {detailsMessage && selectedConversationId && authHeader && (
        <MessageDetailsModal
          isOpen={Boolean(detailsMessage)}
          onClose={() => setDetailsMessage(null)}
          conversationId={selectedConversationId}
          messageId={detailsMessage.id}
          authHeader={authHeader}
        />
      )}
    </div>
  );
};
    const handleMessageExpired = (event: { messageId: string; conversationId: string; expiredAt: string }) => {
      if (event.conversationId === selectedConversationId) setMessages((prev) => prev.map((m) => m.id === event.messageId ? { ...m, isDeleted: true, content: 'This message was deleted', attachments: undefined, poll: undefined, mentions: undefined, reactions: [], deletedAt: event.expiredAt } : m));
    };
  realtime.on('message:expired', handleMessageExpired);
  realtime.off('message:expired', handleMessageExpired);

  const handleDisappearingDurationChange = async (duration: DisappearingMessageDuration) => {
    if (!authHeader || !selectedConversationId) return;
    const result = await msgController.setDisappearingPolicy(authHeader, selectedConversationId, { duration });
    if (result.success && result.data) {
      setDisappearingDuration(result.data.duration);
      setActiveConversationDetail((previous) => previous ? { ...previous, disappearingDuration: result.data!.duration, disappearingConfiguredBy: result.data!.configuredBy, disappearingConfiguredAt: result.data!.configuredAt } : previous);
    }
  };
                {activeConversationDetail && (selectedConversation.type !== ConversationType.GROUP || [ConversationMemberRole.OWNER, ConversationMemberRole.ADMIN].includes(activeConversationDetail.members?.find((m) => m.userId === user?.userId)?.role as ConversationMemberRole)) && (
                  <select value={disappearingDuration} onChange={(event) => handleDisappearingDurationChange(Number(event.target.value) as DisappearingMessageDuration)} className="ml-2 max-w-[110px] rounded border border-[#24322B] bg-[#0F1411] px-1.5 py-1 text-[10px] text-[#D2E8DD]" title="Disappearing messages">
                    <option value={DisappearingMessageDuration.OFF}>Messages: Off</option>
                    <option value={DisappearingMessageDuration.HOURS_24}>Messages: 24h</option>
                    <option value={DisappearingMessageDuration.DAYS_7}>Messages: 7d</option>
                    <option value={DisappearingMessageDuration.DAYS_30}>Messages: 30d</option>
                  </select>
                )}
                          {msg.expiresAt && !isDeleted && <span className="text-[#D4AF37]">expires {new Date(msg.expiresAt).toLocaleDateString()}</span>}
