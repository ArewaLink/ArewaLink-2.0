import 'package:flutter/material.dart';
import '../design_system/tokens.dart';
import 'group_info_screen.dart';

class GroupChatMessageMobile {
  final String id;
  final String conversationId;
  final String senderId;
  final String senderName;
  final String content;
  final DateTime createdAt;
  final bool isMe;

  GroupChatMessageMobile({
    required this.id,
    required this.conversationId,
    required this.senderId,
    required this.senderName,
    required this.content,
    required this.createdAt,
    required this.isMe,
  });
}

class GroupChatScreen extends StatefulWidget {
  final String conversationId;
  final String title;
  final int initialMemberCount;
  final GroupRoleMobile myRole;
  final bool onlyAdminsCanPost;

  const GroupChatScreen({
    Key? key,
    required this.conversationId,
    required this.title,
    this.initialMemberCount = 4,
    this.myRole = GroupRoleMobile.member,
    this.onlyAdminsCanPost = false,
  }) : super(key: key);

  @override
  State<GroupChatScreen> createState() => _GroupChatScreenState();
}

class _GroupChatScreenState extends State<GroupChatScreen> {
  final TextEditingController _textController = TextEditingController();
  final ScrollController _scrollController = ScrollController();

  late List<GroupChatMessageMobile> _messages;
  bool _isSending = false;

  @override
  void initState() {
    super.initState();
    _messages = [
      GroupChatMessageMobile(
        id: 'g-msg-1',
        conversationId: widget.conversationId,
        senderId: 'u-1111',
        senderName: 'Ahmad Bello',
        content: 'Barka da zuwa to the group conversation!',
        createdAt: DateTime.now().subtract(const Duration(minutes: 25)),
        isMe: false,
      ),
      GroupChatMessageMobile(
        id: 'g-msg-2',
        conversationId: widget.conversationId,
        senderId: 'u-2222',
        senderName: 'Fatima Zahra',
        content: 'Step 09 member management and admin roles are active now.',
        createdAt: DateTime.now().subtract(const Duration(minutes: 15)),
        isMe: false,
      ),
      GroupChatMessageMobile(
        id: 'g-msg-3',
        conversationId: widget.conversationId,
        senderId: 'my-user-id',
        senderName: 'You',
        content:
            'Madalla! The group conversation architecture is running smoothly.',
        createdAt: DateTime.now().subtract(const Duration(minutes: 5)),
        isMe: true,
      ),
    ];
  }

  bool get _canPost {
    if (!widget.onlyAdminsCanPost) return true;
    return widget.myRole == GroupRoleMobile.owner ||
        widget.myRole == GroupRoleMobile.admin;
  }

  void _sendMessage() {
    final text = _textController.text.trim();
    if (text.isEmpty || !_canPost) return;

    setState(() {
      _messages.add(
        GroupChatMessageMobile(
          id: 'g-msg-${DateTime.now().millisecondsSinceEpoch}',
          conversationId: widget.conversationId,
          senderId: 'my-user-id',
          senderName: 'You',
          content: text,
          createdAt: DateTime.now(),
          isMe: true,
        ),
      );
      _textController.clear();
    });

    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scrollController.hasClients) {
        _scrollController.animateTo(
          _scrollController.position.maxScrollExtent,
          duration: const Duration(milliseconds: 250),
          curve: Curves.easeOut,
        );
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: ArewaColors.darkBackground,
      appBar: AppBar(
        backgroundColor: ArewaColors.darkCard,
        elevation: 0,
        titleSpacing: 0,
        leading: IconButton(
          icon: const Icon(Icons.arrow_back,
              color: ArewaColors.darkTextSecondary),
          onPressed: () => Navigator.pop(context),
        ),
        title: InkWell(
          onTap: () {
            Navigator.push(
              context,
              MaterialPageRoute(
                builder: (_) => GroupInfoScreen(
                  groupId: widget.conversationId,
                  initialTitle: widget.title,
                  myRole: widget.myRole,
                ),
              ),
            );
          },
          child: Row(
            children: [
              Container(
                width: 36,
                height: 36,
                decoration: BoxDecoration(
                  color: ArewaColors.primary600,
                  shape: BoxShape.circle,
                  border: Border.all(
                      color: ArewaColors.accent500.withValues(alpha: 0.3)),
                ),
                child: const Center(
                  child:
                      Icon(Icons.group, color: ArewaColors.accent500, size: 18),
                ),
              ),
              const SizedBox(width: ArewaSpacing.sm),
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    widget.title,
                    style: const TextStyle(
                      color: ArewaColors.darkTextPrimary,
                      fontSize: 14,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  Text(
                    '${widget.initialMemberCount} members',
                    style: const TextStyle(
                        color: ArewaColors.darkTextMuted, fontSize: 11),
                  ),
                ],
              ),
            ],
          ),
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.info_outline,
                color: ArewaColors.darkTextSecondary),
            onPressed: () {
              Navigator.push(
                context,
                MaterialPageRoute(
                  builder: (_) => GroupInfoScreen(
                    groupId: widget.conversationId,
                    initialTitle: widget.title,
                    myRole: widget.myRole,
                  ),
                ),
              );
            },
          ),
        ],
      ),
      body: Column(
        children: [
          // Messages Timeline
          Expanded(
            child: ListView.builder(
              controller: _scrollController,
              padding: const EdgeInsets.symmetric(
                  horizontal: ArewaSpacing.md, vertical: ArewaSpacing.sm),
              itemCount: _messages.length,
              itemBuilder: (context, index) {
                final msg = _messages[index];
                return Padding(
                  padding: const EdgeInsets.symmetric(vertical: 4),
                  child: Align(
                    alignment:
                        msg.isMe ? Alignment.centerRight : Alignment.centerLeft,
                    child: Container(
                      constraints: BoxConstraints(
                          maxWidth: MediaQuery.of(context).size.width * 0.78),
                      padding: const EdgeInsets.symmetric(
                          horizontal: ArewaSpacing.md, vertical: 10),
                      decoration: BoxDecoration(
                        color: msg.isMe
                            ? ArewaColors.primary600
                            : ArewaColors.darkCard,
                        borderRadius: BorderRadius.only(
                          topLeft: const Radius.circular(ArewaRadius.lg),
                          topRight: const Radius.circular(ArewaRadius.lg),
                          bottomLeft:
                              Radius.circular(msg.isMe ? ArewaRadius.lg : 6),
                          bottomRight:
                              Radius.circular(msg.isMe ? 6 : ArewaRadius.lg),
                        ),
                        border: Border.all(
                          color: msg.isMe
                              ? ArewaColors.primary500.withValues(alpha: 0.35)
                              : ArewaColors.darkBorder,
                        ),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          if (!msg.isMe)
                            Padding(
                              padding: const EdgeInsets.only(bottom: 2),
                              child: Text(
                                msg.senderName,
                                style: const TextStyle(
                                  color: ArewaColors.accent500,
                                  fontSize: 11,
                                  fontWeight: FontWeight.bold,
                                ),
                              ),
                            ),
                          Text(
                            msg.content,
                            style: const TextStyle(
                              color: ArewaColors.darkTextPrimary,
                              fontSize: 13,
                              height: 1.35,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Align(
                            alignment: Alignment.bottomRight,
                            child: Text(
                              '${msg.createdAt.hour}:${msg.createdAt.minute.toString().padLeft(2, '0')}',
                              style: const TextStyle(
                                  color: ArewaColors.darkTextMuted,
                                  fontSize: 9),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                );
              },
            ),
          ),

          // Composer or Admin-only warning banner
          if (!_canPost)
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(ArewaSpacing.md),
              color: ArewaColors.darkCard,
              child: const Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Icon(Icons.lock, color: ArewaColors.accent500, size: 16),
                  SizedBox(width: 8),
                  Text(
                    'Only group administrators can send messages',
                    style: TextStyle(
                        color: ArewaColors.darkTextSecondary, fontSize: 12),
                  ),
                ],
              ),
            )
          else
            Container(
              padding: const EdgeInsets.symmetric(
                  horizontal: ArewaSpacing.sm, vertical: ArewaSpacing.xs),
              color: ArewaColors.darkCard,
              child: SafeArea(
                child: Row(
                  children: [
                    IconButton(
                      icon: const Icon(Icons.attach_file,
                          color: ArewaColors.darkTextSecondary),
                      onPressed: () {
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(
                              content: Text(
                                  'Attachment foundation ready for media step')),
                        );
                      },
                    ),
                    Expanded(
                      child: TextField(
                        controller: _textController,
                        style: const TextStyle(
                            color: ArewaColors.darkTextPrimary, fontSize: 13),
                        decoration: InputDecoration(
                          hintText: 'Type a message...',
                          hintStyle:
                              const TextStyle(color: ArewaColors.darkTextMuted),
                          filled: true,
                          fillColor: ArewaColors.darkBackground,
                          contentPadding: const EdgeInsets.symmetric(
                              horizontal: 14, vertical: 8),
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(ArewaRadius.xl),
                            borderSide:
                                const BorderSide(color: ArewaColors.darkBorder),
                          ),
                          focusedBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(ArewaRadius.xl),
                            borderSide:
                                const BorderSide(color: ArewaColors.accent500),
                          ),
                        ),
                        onSubmitted: (_) => _sendMessage(),
                      ),
                    ),
                    const SizedBox(width: ArewaSpacing.xs),
                    IconButton(
                      icon:
                          const Icon(Icons.send, color: ArewaColors.accent500),
                      onPressed: _sendMessage,
                      splashRadius: 20,
                    ),
                  ],
                ),
              ),
            ),
        ],
      ),
    );
  }
}
