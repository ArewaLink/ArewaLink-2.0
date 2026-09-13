import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../design_system/tokens.dart';

enum MessageTypeMobile { text, image, file, audio, system }

enum MessageStatusMobile { sending, sent, delivered, read, failed }

const List<String> approvedReactions = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

class MobileChatMessage {
  final String id;
  final String conversationId;
  final String senderId;
  final String senderName;
  String content;
  final MessageTypeMobile type;
  MessageStatusMobile status;
  DateTime createdAt;
  final bool isMe;

  // Step 10: Interaction fields
  String? replyToId;
  String? replyToContent;
  String? replyToSenderName;
  Map<String, List<String>> reactions;
  bool isEdited;
  DateTime? editedAt;
  bool isDeleted;
  DateTime? deletedAt;
  bool isForwarded;

  MobileChatMessage({
    required this.id,
    required this.conversationId,
    required this.senderId,
    required this.senderName,
    required this.content,
    this.type = MessageTypeMobile.text,
    this.status = MessageStatusMobile.sent,
    required this.createdAt,
    required this.isMe,
    this.replyToId,
    this.replyToContent,
    this.replyToSenderName,
    Map<String, List<String>>? reactions,
    this.isEdited = false,
    this.editedAt,
    this.isDeleted = false,
    this.deletedAt,
    this.isForwarded = false,
  }) : reactions = reactions ?? {};
}

class DirectChatScreen extends StatefulWidget {
  final String conversationId;
  final String participantUserId;
  final String participantName;
  final String participantHandle;
  final String? participantAvatarUrl;
  final bool isOnline;
  final String? lastSeen;

  const DirectChatScreen({
    Key? key,
    required this.conversationId,
    required this.participantUserId,
    required this.participantName,
    required this.participantHandle,
    this.participantAvatarUrl,
    this.isOnline = true,
    this.lastSeen,
  }) : super(key: key);

  @override
  State<DirectChatScreen> createState() => _DirectChatScreenState();
}

class _DirectChatScreenState extends State<DirectChatScreen> {
  final TextEditingController _textController = TextEditingController();
  final ScrollController _scrollController = ScrollController();
  final FocusNode _focusNode = FocusNode();

  bool _isSending = false;
  bool _isBlocked = false;
  bool _isParticipantTyping = false;

  // Step 10: Interaction State
  MobileChatMessage? _replyingTo;
  MobileChatMessage? _editingMessage;
  bool _isSelectionMode = false;
  final Set<String> _selectedMessageIds = {};

  late List<MobileChatMessage> _messages;

  @override
  void initState() {
    super.initState();
    _messages = [
      MobileChatMessage(
        id: 'msg-init-1',
        conversationId: widget.conversationId,
        senderId: widget.participantUserId,
        senderName: widget.participantName,
        content: 'Salama aleikum! How is the project going?',
        createdAt: DateTime.now().subtract(const Duration(minutes: 25)),
        isMe: false,
        status: MessageStatusMobile.read,
        reactions: {
          '👍': [widget.participantUserId]
        },
      ),
      MobileChatMessage(
        id: 'msg-init-2',
        conversationId: widget.conversationId,
        senderId: 'current-user-id',
        senderName: 'You',
        content:
            'Wa aleikum salam! Step 10 advanced message interactions are now active.',
        createdAt: DateTime.now().subtract(const Duration(minutes: 10)),
        isMe: true,
        status: MessageStatusMobile.read,
        reactions: {
          '❤️': ['current-user-id', widget.participantUserId]
        },
      ),
    ];
  }

  @override
  void dispose() {
    _textController.dispose();
    _scrollController.dispose();
    _focusNode.dispose();
    super.dispose();
  }

  void _sendMessage() {
    final text = _textController.text.trim();
    if (text.isEmpty || _isSending || _isBlocked) return;

    if (_editingMessage != null) {
      // Complete Message Edit
      setState(() {
        _editingMessage!.content = text;
        _editingMessage!.isEdited = true;
        _editingMessage!.editedAt = DateTime.now();
        _editingMessage = null;
        _textController.clear();
      });
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Message updated'),
          backgroundColor: ArewaColors.darkCard,
        ),
      );
      return;
    }

    final newMsg = MobileChatMessage(
      id: 'msg-${DateTime.now().millisecondsSinceEpoch}',
      conversationId: widget.conversationId,
      senderId: 'current-user-id',
      senderName: 'You',
      content: text,
      createdAt: DateTime.now(),
      isMe: true,
      status: MessageStatusMobile.sent,
      replyToId: _replyingTo?.id,
      replyToContent: _replyingTo?.content,
      replyToSenderName: _replyingTo?.senderName,
    );

    setState(() {
      _messages.add(newMsg);
      _replyingTo = null;
      _textController.clear();
    });

    _scrollToBottom();
  }

  void _scrollToBottom() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scrollController.hasClients) {
        _scrollController.animateTo(
          _scrollController.position.maxScrollExtent + 120,
          duration: const Duration(milliseconds: 250),
          curve: Curves.easeOut,
        );
      }
    });
  }

  // --- Step 10 Interaction Methods ---

  void _toggleReaction(MobileChatMessage msg, String emoji) {
    setState(() {
      final currentUsers = msg.reactions[emoji] ?? [];
      const myId = 'current-user-id';

      if (currentUsers.contains(myId)) {
        currentUsers.remove(myId);
        if (currentUsers.isEmpty) {
          msg.reactions.remove(emoji);
        } else {
          msg.reactions[emoji] = currentUsers;
        }
      } else {
        msg.reactions[emoji] = [...currentUsers, myId];
      }
    });
  }

  bool _canEditMessage(MobileChatMessage msg) {
    if (msg.isDeleted || !msg.isMe || msg.type != MessageTypeMobile.text)
      return false;
    return DateTime.now().difference(msg.createdAt).inMinutes <= 15;
  }

  bool _canDeleteForEveryone(MobileChatMessage msg) {
    if (msg.isDeleted) return false;
    if (msg.isMe && DateTime.now().difference(msg.createdAt).inHours <= 24) {
      return true;
    }
    return false;
  }

  void _startEditing(MobileChatMessage msg) {
    if (!_canEditMessage(msg)) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content:
              Text('Messages can only be edited within 15 minutes of sending.'),
          backgroundColor: ArewaColors.warning,
        ),
      );
      return;
    }

    setState(() {
      _editingMessage = msg;
      _replyingTo = null;
      _textController.text = msg.content;
    });
    _focusNode.requestFocus();
  }

  void _startReplying(MobileChatMessage msg) {
    setState(() {
      _replyingTo = msg;
      _editingMessage = null;
    });
    _focusNode.requestFocus();
  }

  void _promptDeleteMessage(MobileChatMessage msg) {
    final canEveryone = _canDeleteForEveryone(msg);

    showModalBottomSheet(
      context: context,
      backgroundColor: ArewaColors.darkCard,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.symmetric(
              vertical: ArewaSpacing.md, horizontal: ArewaSpacing.lg),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 40,
                height: 4,
                decoration: BoxDecoration(
                  color: ArewaColors.darkBorder,
                  borderRadius: BorderRadius.circular(2),
                ),
              ),
              const SizedBox(height: ArewaSpacing.md),
              const Text(
                'Delete Message',
                style: TextStyle(
                  color: ArewaColors.darkTextPrimary,
                  fontSize: 16,
                  fontWeight: FontWeight.bold,
                ),
              ),
              const SizedBox(height: ArewaSpacing.sm),
              ListTile(
                leading:
                    const Icon(Icons.delete_outline, color: ArewaColors.error),
                title: const Text('Delete for me',
                    style: TextStyle(color: ArewaColors.darkTextPrimary)),
                onTap: () {
                  Navigator.pop(ctx);
                  setState(() {
                    _messages.removeWhere((m) => m.id == msg.id);
                  });
                },
              ),
              if (canEveryone)
                ListTile(
                  leading: const Icon(Icons.delete_forever,
                      color: ArewaColors.error),
                  title: const Text('Delete for everyone',
                      style: TextStyle(color: ArewaColors.error)),
                  onTap: () {
                    Navigator.pop(ctx);
                    setState(() {
                      msg.isDeleted = true;
                      msg.content = 'This message was deleted';
                      msg.deletedAt = DateTime.now();
                    });
                  },
                ),
            ],
          ),
        ),
      ),
    );
  }

  void _forwardMessage(MobileChatMessage msg) {
    setState(() {
      msg.isForwarded = true;
    });
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('Message forwarded successfully'),
        backgroundColor: ArewaColors.darkCard,
      ),
    );
  }

  void _showMessageDetails(MobileChatMessage msg) {
    showModalBottomSheet(
      context: context,
      backgroundColor: ArewaColors.darkCard,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(ArewaSpacing.lg),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Message Details',
                style: TextStyle(
                  color: ArewaColors.darkTextPrimary,
                  fontSize: 17,
                  fontWeight: FontWeight.bold,
                ),
              ),
              const SizedBox(height: ArewaSpacing.md),
              Row(
                children: [
                  const Icon(Icons.done_all,
                      color: ArewaColors.accent500, size: 18),
                  const SizedBox(width: 8),
                  const Text('Read by ',
                      style: TextStyle(
                          color: ArewaColors.darkTextSecondary, fontSize: 13)),
                  Text(
                    widget.participantName,
                    style: const TextStyle(
                        color: ArewaColors.darkTextPrimary,
                        fontWeight: FontWeight.bold,
                        fontSize: 13),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              Row(
                children: [
                  const Icon(Icons.done,
                      color: ArewaColors.darkTextMuted, size: 18),
                  const SizedBox(width: 8),
                  const Text('Delivered',
                      style: TextStyle(
                          color: ArewaColors.darkTextSecondary, fontSize: 13)),
                ],
              ),
              const SizedBox(height: 12),
              Text(
                'Sent at: ${msg.createdAt.toLocal().toString().substring(0, 16)}',
                style: const TextStyle(
                    color: ArewaColors.darkTextMuted, fontSize: 12),
              ),
              if (msg.isEdited) ...[
                const SizedBox(height: 4),
                Text(
                  'Edited at: ${msg.editedAt?.toLocal().toString().substring(0, 16) ?? 'Recently'}',
                  style: const TextStyle(
                      color: ArewaColors.accent500, fontSize: 12),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }

  void _showMessageContextMenu(MobileChatMessage msg) {
    if (_isSelectionMode) {
      _toggleSelection(msg.id);
      return;
    }

    showModalBottomSheet(
      context: context,
      backgroundColor: ArewaColors.darkCard,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            // Quick reaction bar
            if (!msg.isDeleted)
              Container(
                padding:
                    const EdgeInsets.symmetric(vertical: 12, horizontal: 16),
                decoration: const BoxDecoration(
                  border:
                      Border(bottom: BorderSide(color: ArewaColors.darkBorder)),
                ),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceAround,
                  children: approvedReactions.map((emoji) {
                    final hasReacted = (msg.reactions[emoji] ?? [])
                        .contains('current-user-id');
                    return GestureDetector(
                      onTap: () {
                        Navigator.pop(ctx);
                        _toggleReaction(msg, emoji);
                      },
                      child: Container(
                        padding: const EdgeInsets.all(8),
                        decoration: BoxDecoration(
                          color: hasReacted
                              ? ArewaColors.primary600.withValues(alpha: 0.4)
                              : Colors.transparent,
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child:
                            Text(emoji, style: const TextStyle(fontSize: 22)),
                      ),
                    );
                  }).toList(),
                ),
              ),
            // Actions
            if (!msg.isDeleted)
              ListTile(
                leading:
                    const Icon(Icons.reply, color: ArewaColors.darkTextPrimary),
                title: const Text('Reply',
                    style: TextStyle(color: ArewaColors.darkTextPrimary)),
                onTap: () {
                  Navigator.pop(ctx);
                  _startReplying(msg);
                },
              ),
            if (!msg.isDeleted)
              ListTile(
                leading:
                    const Icon(Icons.copy, color: ArewaColors.darkTextPrimary),
                title: const Text('Copy Text',
                    style: TextStyle(color: ArewaColors.darkTextPrimary)),
                onTap: () {
                  Clipboard.setData(ClipboardData(text: msg.content));
                  Navigator.pop(ctx);
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(
                        content: Text('Message copied to clipboard')),
                  );
                },
              ),
            if (!msg.isDeleted && _canEditMessage(msg))
              ListTile(
                leading: const Icon(Icons.edit_outlined,
                    color: ArewaColors.accent500),
                title: const Text('Edit',
                    style: TextStyle(color: ArewaColors.darkTextPrimary)),
                onTap: () {
                  Navigator.pop(ctx);
                  _startEditing(msg);
                },
              ),
            if (!msg.isDeleted)
              ListTile(
                leading: const Icon(Icons.forward,
                    color: ArewaColors.darkTextPrimary),
                title: const Text('Forward',
                    style: TextStyle(color: ArewaColors.darkTextPrimary)),
                onTap: () {
                  Navigator.pop(ctx);
                  _forwardMessage(msg);
                },
              ),
            ListTile(
              leading: const Icon(Icons.check_box_outlined,
                  color: ArewaColors.darkTextPrimary),
              title: const Text('Select Message',
                  style: TextStyle(color: ArewaColors.darkTextPrimary)),
              onTap: () {
                Navigator.pop(ctx);
                setState(() {
                  _isSelectionMode = true;
                  _selectedMessageIds.add(msg.id);
                });
              },
            ),
            if (msg.isMe)
              ListTile(
                leading: const Icon(Icons.info_outline,
                    color: ArewaColors.darkTextPrimary),
                title: const Text('Message Details',
                    style: TextStyle(color: ArewaColors.darkTextPrimary)),
                onTap: () {
                  Navigator.pop(ctx);
                  _showMessageDetails(msg);
                },
              ),
            ListTile(
              leading:
                  const Icon(Icons.delete_outline, color: ArewaColors.error),
              title: const Text('Delete',
                  style: TextStyle(color: ArewaColors.error)),
              onTap: () {
                Navigator.pop(ctx);
                _promptDeleteMessage(msg);
              },
            ),
          ],
        ),
      ),
    );
  }

  void _toggleSelection(String id) {
    setState(() {
      if (_selectedMessageIds.contains(id)) {
        _selectedMessageIds.remove(id);
        if (_selectedMessageIds.isEmpty) {
          _isSelectionMode = false;
        }
      } else {
        _selectedMessageIds.add(id);
      }
    });
  }

  void _batchDelete() {
    if (_selectedMessageIds.isEmpty) return;
    setState(() {
      _messages.removeWhere((m) => _selectedMessageIds.contains(m.id));
      _selectedMessageIds.clear();
      _isSelectionMode = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: ArewaColors.darkBackground,
      resizeToAvoidBottomInset: true,
      appBar: _isSelectionMode ? _buildSelectionAppBar() : _buildNormalAppBar(),
      body: SafeArea(
        child: Column(
          children: [
            Expanded(
              child: ListView.builder(
                controller: _scrollController,
                padding: const EdgeInsets.symmetric(
                  horizontal: ArewaSpacing.md,
                  vertical: ArewaSpacing.sm,
                ),
                itemCount: _messages.length,
                itemBuilder: (context, index) {
                  final msg = _messages[index];
                  return _buildMessageItem(msg);
                },
              ),
            ),
            _buildComposer(),
          ],
        ),
      ),
    );
  }

  PreferredSizeWidget _buildSelectionAppBar() {
    return AppBar(
      backgroundColor: ArewaColors.darkCard,
      elevation: 0,
      leading: IconButton(
        icon: const Icon(Icons.close, color: ArewaColors.darkTextPrimary),
        onPressed: () {
          setState(() {
            _isSelectionMode = false;
            _selectedMessageIds.clear();
          });
        },
      ),
      title: Text(
        '${_selectedMessageIds.length} selected',
        style: const TextStyle(
          color: ArewaColors.darkTextPrimary,
          fontSize: 16,
          fontWeight: FontWeight.bold,
        ),
      ),
      actions: [
        IconButton(
          icon:
              const Icon(Icons.select_all, color: ArewaColors.darkTextPrimary),
          onPressed: () {
            setState(() {
              _selectedMessageIds.addAll(_messages.map((m) => m.id));
            });
          },
          tooltip: 'Select All',
        ),
        IconButton(
          icon: const Icon(Icons.forward, color: ArewaColors.darkTextPrimary),
          onPressed: _selectedMessageIds.isNotEmpty
              ? () {
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(
                        content: Text(
                            'Forwarding ${_selectedMessageIds.length} messages')),
                  );
                  setState(() {
                    _isSelectionMode = false;
                    _selectedMessageIds.clear();
                  });
                }
              : null,
          tooltip: 'Forward',
        ),
        IconButton(
          icon: const Icon(Icons.delete_outline, color: ArewaColors.error),
          onPressed: _selectedMessageIds.isNotEmpty ? _batchDelete : null,
          tooltip: 'Delete Selected',
        ),
      ],
    );
  }

  PreferredSizeWidget _buildNormalAppBar() {
    return AppBar(
      backgroundColor: ArewaColors.darkCard,
      elevation: 0,
      titleSpacing: 0,
      iconTheme: const IconThemeData(color: ArewaColors.darkTextPrimary),
      title: Row(
        children: [
          Stack(
            children: [
              CircleAvatar(
                radius: 20,
                backgroundColor: ArewaColors.primary700,
                backgroundImage: widget.participantAvatarUrl != null
                    ? NetworkImage(widget.participantAvatarUrl!)
                    : null,
                child: widget.participantAvatarUrl == null
                    ? Text(
                        widget.participantName.isNotEmpty
                            ? widget.participantName[0].toUpperCase()
                            : 'U',
                        style: const TextStyle(
                          color: ArewaColors.accent500,
                          fontWeight: FontWeight.bold,
                          fontSize: 16,
                        ),
                      )
                    : null,
              ),
              if (widget.isOnline)
                Positioned(
                  right: 0,
                  bottom: 0,
                  child: Container(
                    width: 11,
                    height: 11,
                    decoration: BoxDecoration(
                      color: ArewaColors.success,
                      shape: BoxShape.circle,
                      border: Border.all(
                        color: ArewaColors.darkCard,
                        width: 2,
                      ),
                    ),
                  ),
                ),
            ],
          ),
          const SizedBox(width: ArewaSpacing.sm),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  widget.participantName,
                  style: const TextStyle(
                    color: ArewaColors.darkTextPrimary,
                    fontSize: 15,
                    fontWeight: FontWeight.w600,
                  ),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
                Text(
                  _isParticipantTyping
                      ? 'typing...'
                      : (widget.isOnline
                          ? 'Online'
                          : (widget.lastSeen ??
                              '@${widget.participantHandle}')),
                  style: TextStyle(
                    color: _isParticipantTyping
                        ? ArewaColors.accent500
                        : (widget.isOnline
                            ? ArewaColors.success
                            : ArewaColors.darkTextMuted),
                    fontSize: 12,
                    fontStyle: _isParticipantTyping
                        ? FontStyle.italic
                        : FontStyle.normal,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
      actions: [
        IconButton(
          icon: const Icon(Icons.call_outlined,
              color: ArewaColors.darkTextSecondary),
          onPressed: () {
            ScaffoldMessenger.of(context).showSnackBar(
              const SnackBar(
                  content: Text('Audio call foundation initialized')),
            );
          },
        ),
        IconButton(
          icon: const Icon(Icons.videocam_outlined,
              color: ArewaColors.darkTextSecondary),
          onPressed: () {
            ScaffoldMessenger.of(context).showSnackBar(
              const SnackBar(
                  content: Text('Video call foundation initialized')),
            );
          },
        ),
        PopupMenuButton<String>(
          icon:
              const Icon(Icons.more_vert, color: ArewaColors.darkTextSecondary),
          color: ArewaColors.darkCard,
          onSelected: (val) {
            if (val == 'select') {
              setState(() {
                _isSelectionMode = true;
              });
            } else if (val == 'block') {
              setState(() => _isBlocked = true);
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(content: Text('Contact blocked.')),
              );
            }
          },
          itemBuilder: (ctx) => [
            const PopupMenuItem(
                value: 'select',
                child: Text('Select Messages',
                    style: TextStyle(color: ArewaColors.darkTextPrimary))),
            const PopupMenuItem(
                value: 'block',
                child: Text('Block Contact',
                    style: TextStyle(color: ArewaColors.error))),
          ],
        ),
      ],
    );
  }

  Widget _buildMessageItem(MobileChatMessage msg) {
    final isSelected = _selectedMessageIds.contains(msg.id);
    final timeStr =
        '${msg.createdAt.hour.toString().padLeft(2, '0')}:${msg.createdAt.minute.toString().padLeft(2, '0')}';

    return GestureDetector(
      onLongPress: () => _showMessageContextMenu(msg),
      onTap: () {
        if (_isSelectionMode) {
          _toggleSelection(msg.id);
        }
      },
      child: Container(
        color: isSelected
            ? ArewaColors.primary600.withValues(alpha: 0.15)
            : Colors.transparent,
        margin: const EdgeInsets.symmetric(vertical: 4),
        padding: const EdgeInsets.symmetric(horizontal: 2),
        child: Row(
          mainAxisAlignment:
              msg.isMe ? MainAxisAlignment.end : MainAxisAlignment.start,
          crossAxisAlignment: CrossAxisAlignment.end,
          children: [
            if (_isSelectionMode)
              Padding(
                padding: const EdgeInsets.only(right: 8, bottom: 8),
                child: Icon(
                  isSelected ? Icons.check_box : Icons.check_box_outline_blank,
                  color: isSelected
                      ? ArewaColors.primary400
                      : ArewaColors.darkTextMuted,
                  size: 20,
                ),
              ),
            ConstrainedBox(
              constraints: BoxConstraints(
                maxWidth: MediaQuery.of(context).size.width * 0.78,
              ),
              child: Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                decoration: BoxDecoration(
                  color: msg.isDeleted
                      ? ArewaColors.darkCard.withValues(alpha: 0.6)
                      : (msg.isMe
                          ? ArewaColors.primary600
                          : ArewaColors.darkCard),
                  borderRadius: BorderRadius.only(
                    topLeft: const Radius.circular(16),
                    topRight: const Radius.circular(16),
                    bottomLeft: Radius.circular(msg.isMe ? 16 : 6),
                    bottomRight: Radius.circular(msg.isMe ? 6 : 16),
                  ),
                  border: Border.all(
                    color: msg.isDeleted
                        ? ArewaColors.darkBorder.withValues(alpha: 0.4)
                        : (msg.isMe
                            ? ArewaColors.primary500.withValues(alpha: 0.35)
                            : ArewaColors.darkBorder),
                    width: 1,
                  ),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    // Forwarded indicator
                    if (msg.isForwarded && !msg.isDeleted)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 4),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: const [
                            Icon(Icons.forward,
                                size: 12, color: ArewaColors.accent500),
                            SizedBox(width: 4),
                            Text(
                              'Forwarded',
                              style: TextStyle(
                                color: ArewaColors.accent500,
                                fontSize: 11,
                                fontStyle: FontStyle.italic,
                                fontWeight: FontWeight.w500,
                              ),
                            ),
                          ],
                        ),
                      ),

                    // Quoted / Reply Preview Block
                    if (msg.replyToId != null && !msg.isDeleted)
                      Container(
                        margin: const EdgeInsets.only(bottom: 6),
                        padding: const EdgeInsets.all(6),
                        decoration: BoxDecoration(
                          color: Colors.black.withValues(alpha: 0.25),
                          borderRadius: BorderRadius.circular(6),
                          border: const Border(
                            left: BorderSide(
                                color: ArewaColors.accent500, width: 3),
                          ),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              msg.replyToSenderName ?? 'Reply',
                              style: const TextStyle(
                                color: ArewaColors.accent500,
                                fontSize: 11,
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                            Text(
                              msg.replyToContent ?? '',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                color: ArewaColors.darkTextSecondary,
                                fontSize: 11,
                              ),
                            ),
                          ],
                        ),
                      ),

                    // Message Content
                    Text(
                      msg.content,
                      style: TextStyle(
                        color: msg.isDeleted
                            ? ArewaColors.darkTextMuted
                            : ArewaColors.darkTextPrimary,
                        fontSize: 14.5,
                        fontStyle:
                            msg.isDeleted ? FontStyle.italic : FontStyle.normal,
                        height: 1.35,
                      ),
                    ),
                    const SizedBox(height: 4),

                    // Timestamp and Status
                    Row(
                      mainAxisSize: MainAxisSize.min,
                      mainAxisAlignment: MainAxisAlignment.end,
                      children: [
                        if (msg.isEdited && !msg.isDeleted)
                          const Padding(
                            padding: EdgeInsets.only(right: 4),
                            child: Text(
                              '(edited)',
                              style: TextStyle(
                                color: ArewaColors.accent500,
                                fontSize: 10,
                                fontStyle: FontStyle.italic,
                              ),
                            ),
                          ),
                        Text(
                          timeStr,
                          style: TextStyle(
                            color: msg.isMe
                                ? ArewaColors.accent100.withValues(alpha: 0.8)
                                : ArewaColors.darkTextMuted,
                            fontSize: 11,
                          ),
                        ),
                        if (msg.isMe && !msg.isDeleted) ...[
                          const SizedBox(width: 4),
                          Icon(
                            msg.status == MessageStatusMobile.read
                                ? Icons.done_all
                                : (msg.status == MessageStatusMobile.delivered
                                    ? Icons.done_all
                                    : (msg.status == MessageStatusMobile.sending
                                        ? Icons.access_time
                                        : Icons.done)),
                            size: 14,
                            color: msg.status == MessageStatusMobile.read
                                ? ArewaColors.accent500
                                : (msg.status == MessageStatusMobile.delivered
                                    ? ArewaColors.accent100
                                        .withValues(alpha: 0.9)
                                    : ArewaColors.accent100
                                        .withValues(alpha: 0.6)),
                          ),
                        ],
                      ],
                    ),

                    // Reactions Pill Row
                    if (msg.reactions.isNotEmpty && !msg.isDeleted)
                      Padding(
                        padding: const EdgeInsets.only(top: 4),
                        child: Wrap(
                          spacing: 4,
                          children: msg.reactions.entries.map((entry) {
                            final emoji = entry.key;
                            final count = entry.value.length;
                            final hasReacted =
                                entry.value.contains('current-user-id');
                            return GestureDetector(
                              onTap: () => _toggleReaction(msg, emoji),
                              child: Container(
                                padding: const EdgeInsets.symmetric(
                                    horizontal: 6, vertical: 2),
                                decoration: BoxDecoration(
                                  color: hasReacted
                                      ? ArewaColors.primary600
                                          .withValues(alpha: 0.5)
                                      : ArewaColors.darkBackground,
                                  borderRadius: BorderRadius.circular(12),
                                  border: Border.all(
                                    color: hasReacted
                                        ? ArewaColors.primary400
                                        : ArewaColors.darkBorder,
                                    width: 1,
                                  ),
                                ),
                                child: Text(
                                  '$emoji $count',
                                  style: const TextStyle(
                                      fontSize: 11,
                                      color: ArewaColors.darkTextPrimary),
                                ),
                              ),
                            );
                          }).toList(),
                        ),
                      ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  /// Explicitly engineered composer layout that prevents collapsing to zero-width
  Widget _buildComposer() {
    if (_isBlocked) {
      return Container(
        width: double.infinity,
        padding: const EdgeInsets.all(ArewaSpacing.md),
        color: ArewaColors.darkCard,
        child: const Center(
          child: Text(
            'You cannot send messages to this contact because of block restrictions.',
            textAlign: TextAlign.center,
            style: TextStyle(color: ArewaColors.error, fontSize: 13),
          ),
        ),
      );
    }

    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        // Reply Banner
        if (_replyingTo != null)
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
            decoration: const BoxDecoration(
              color: ArewaColors.darkCard,
              border: Border(
                top: BorderSide(color: ArewaColors.darkBorder),
                bottom: BorderSide(color: ArewaColors.darkBorder),
              ),
            ),
            child: Row(
              children: [
                const Icon(Icons.reply, color: ArewaColors.accent500, size: 18),
                const SizedBox(width: 8),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        'Replying to ${_replyingTo!.senderName}',
                        style: const TextStyle(
                          color: ArewaColors.accent500,
                          fontSize: 12,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                      Text(
                        _replyingTo!.content,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                            color: ArewaColors.darkTextSecondary, fontSize: 12),
                      ),
                    ],
                  ),
                ),
                IconButton(
                  icon: const Icon(Icons.close,
                      size: 18, color: ArewaColors.darkTextMuted),
                  onPressed: () => setState(() => _replyingTo = null),
                ),
              ],
            ),
          ),

        // Editing Banner
        if (_editingMessage != null)
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
            decoration: const BoxDecoration(
              color: ArewaColors.darkCard,
              border: Border(
                top: BorderSide(color: ArewaColors.darkBorder),
                bottom: BorderSide(color: ArewaColors.darkBorder),
              ),
            ),
            child: Row(
              children: [
                const Icon(Icons.edit, color: ArewaColors.accent500, size: 18),
                const SizedBox(width: 8),
                const Expanded(
                  child: Text(
                    'Editing message (15m window)',
                    style: TextStyle(
                      color: ArewaColors.accent500,
                      fontSize: 12,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                ),
                IconButton(
                  icon: const Icon(Icons.close,
                      size: 18, color: ArewaColors.darkTextMuted),
                  onPressed: () => setState(() {
                    _editingMessage = null;
                    _textController.clear();
                  }),
                ),
              ],
            ),
          ),

        // Composer Bar
        Container(
          constraints: const BoxConstraints(
            minHeight: 56.0,
            minWidth: double.infinity,
          ),
          padding: const EdgeInsets.symmetric(
            horizontal: ArewaSpacing.sm,
            vertical: ArewaSpacing.xs,
          ),
          decoration: const BoxDecoration(
            color: ArewaColors.darkCard,
            border: Border(
              top: BorderSide(color: ArewaColors.darkBorder, width: 1),
            ),
          ),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              IconButton(
                icon: const Icon(Icons.attach_file,
                    color: ArewaColors.darkTextSecondary, size: 22),
                onPressed: () {
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(
                        content:
                            Text('Attachment foundation ready for media step')),
                  );
                },
              ),
              Expanded(
                child: Container(
                  constraints: const BoxConstraints(
                    minHeight: 40.0,
                    maxHeight: 120.0,
                  ),
                  padding: const EdgeInsets.symmetric(horizontal: 12.0),
                  decoration: BoxDecoration(
                    color: ArewaColors.darkBackground,
                    borderRadius: BorderRadius.circular(20),
                    border: Border.all(color: ArewaColors.darkBorder),
                  ),
                  child: TextField(
                    controller: _textController,
                    focusNode: _focusNode,
                    keyboardType: TextInputType.multiline,
                    maxLines: null,
                    style: const TextStyle(
                      color: ArewaColors.darkTextPrimary,
                      fontSize: 14.5,
                    ),
                    decoration: InputDecoration(
                      hintText: _editingMessage != null
                          ? 'Update message...'
                          : 'Type a message...',
                      hintStyle: const TextStyle(
                        color: ArewaColors.darkTextMuted,
                        fontSize: 14,
                      ),
                      border: InputBorder.none,
                      isDense: true,
                      contentPadding: const EdgeInsets.symmetric(vertical: 10),
                    ),
                    onSubmitted: (_) => _sendMessage(),
                  ),
                ),
              ),
              const SizedBox(width: ArewaSpacing.xs),
              Container(
                width: 44,
                height: 44,
                decoration: const BoxDecoration(
                  color: ArewaColors.primary600,
                  shape: BoxShape.circle,
                ),
                child: IconButton(
                  icon: Icon(
                    _editingMessage != null ? Icons.check : Icons.send,
                    color: ArewaColors.accent500,
                    size: 20,
                  ),
                  onPressed: _sendMessage,
                  splashRadius: 20,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}
