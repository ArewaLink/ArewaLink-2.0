import 'package:flutter/material.dart';
import '../design_system/tokens.dart';
import 'direct_chat_screen.dart';
import 'group_chat_screen.dart';
import 'group_info_screen.dart';
import 'contacts_screen.dart';
import 'status_screen.dart';
import 'channels_screen.dart';
import 'communities_screen.dart';

class MobileConversationItem {
  final String id;
  final String participantUserId;
  final String title;
  final String handle;
  final String? avatarUrl;
  final String? lastMessagePreview;
  final String? lastMessageTime;
  final int unreadCount;
  final bool isOnline;
  final bool isMuted;
  final bool isGroup;
  final int memberCount;
  final GroupRoleMobile myRole;

  MobileConversationItem({
    required this.id,
    required this.participantUserId,
    required this.title,
    required this.handle,
    this.avatarUrl,
    this.lastMessagePreview,
    this.lastMessageTime,
    this.unreadCount = 0,
    this.isOnline = false,
    this.isMuted = false,
    this.isGroup = false,
    this.memberCount = 1,
    this.myRole = GroupRoleMobile.member,
  });
}

class ChatListScreen extends StatefulWidget {
  const ChatListScreen({Key? key}) : super(key: key);

  @override
  State<ChatListScreen> createState() => _ChatListScreenState();
}

class _ChatListScreenState extends State<ChatListScreen> {
  final TextEditingController _searchController = TextEditingController();
  String _searchQuery = '';

  final List<MobileConversationItem> _conversations = [
    MobileConversationItem(
      id: 'grp-1',
      participantUserId: 'grp-owner-1',
      title: 'Arewa Tech Hub & Founders',
      handle: 'arewa_tech',
      avatarUrl: null,
      lastMessagePreview: 'Step 09 group roles and permissions are active now.',
      lastMessageTime: '11:15 AM',
      unreadCount: 3,
      isGroup: true,
      memberCount: 5,
      myRole: GroupRoleMobile.admin,
    ),
    MobileConversationItem(
      id: 'conv-1',
      participantUserId: 'a1111111-1111-4111-8111-111111111111',
      title: 'Amina Yusuf',
      handle: 'amina_yusuf',
      avatarUrl: null,
      lastMessagePreview:
          'Wa aleikum salam! Step 06 conversation architecture is in place now.',
      lastMessageTime: '10:42 AM',
      unreadCount: 0,
      isOnline: true,
    ),
    MobileConversationItem(
      id: 'conv-2',
      participantUserId: 'b2222222-2222-4222-8222-222222222222',
      title: 'Ibrahim Danladi',
      handle: 'ibrahim_d',
      avatarUrl: null,
      lastMessagePreview: 'The Kano tech meetup notes are ready for review.',
      lastMessageTime: 'Yesterday',
      unreadCount: 2,
      isOnline: false,
    ),
    MobileConversationItem(
      id: 'conv-3',
      participantUserId: 'c3333333-3333-4333-8333-333333333333',
      title: 'Fatima Bello',
      handle: 'fatima_b',
      avatarUrl: null,
      lastMessagePreview: 'Thank you for the quick update on ArewaLink!',
      lastMessageTime: 'Feb 28',
      unreadCount: 0,
      isOnline: true,
    ),
  ];

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final filteredConversations = _conversations.where((c) {
      if (_searchQuery.isEmpty) return true;
      final q = _searchQuery.toLowerCase();
      return c.title.toLowerCase().contains(q) ||
          c.handle.toLowerCase().contains(q) ||
          (c.lastMessagePreview?.toLowerCase().contains(q) ?? false);
    }).toList();

    final statusHighlights = [
      _StatusHighlight(
        title: 'Your Story',
        isMine: true,
        accentColor: ArewaColors.primary500,
      ),
      ...filteredConversations.take(4).map(
            (item) => _StatusHighlight(
              title: item.title,
              isOnline: item.isOnline,
              isMuted: item.isGroup,
              accentColor: item.isGroup
                  ? ArewaColors.primary600
                  : ArewaColors.primary500,
              avatarText:
                  item.title.isNotEmpty ? item.title[0].toUpperCase() : 'U',
            ),
          ),
    ];

    return Scaffold(
      backgroundColor: ArewaColors.darkBackground,
      appBar: AppBar(
        backgroundColor: ArewaColors.darkCard,
        elevation: 0,
        surfaceTintColor: Colors.transparent,
        title: const Text(
          'Chats',
          style: TextStyle(
            color: ArewaColors.darkTextPrimary,
            fontWeight: FontWeight.bold,
            fontSize: 20,
          ),
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.campaign_outlined,
                color: ArewaColors.accent500),
            tooltip: 'Broadcast Channels',
            onPressed: () => Navigator.push(context,
                MaterialPageRoute(builder: (_) => const ChannelsScreen())),
          ),
          IconButton(
            icon: const Icon(Icons.groups_2_outlined,
                color: ArewaColors.accent500),
            tooltip: 'Communities',
            onPressed: () => Navigator.push(context,
                MaterialPageRoute(builder: (_) => const CommunitiesScreen())),
          ),
          IconButton(
            icon: const Icon(Icons.auto_awesome_outlined,
                color: ArewaColors.accent500),
            tooltip: 'Open Status',
            onPressed: () {
              Navigator.push(context,
                  MaterialPageRoute(builder: (_) => const StatusScreen()));
            },
          ),
          IconButton(
            icon: const Icon(Icons.person_search_outlined,
                color: ArewaColors.accent500),
            tooltip: 'Find Contacts',
            onPressed: () {
              Navigator.push(
                context,
                MaterialPageRoute(builder: (_) => const ContactsScreen()),
              );
            },
          ),
        ],
      ),
      floatingActionButton: FloatingActionButton(
        backgroundColor: ArewaColors.primary600,
        foregroundColor: ArewaColors.accent500,
        tooltip: 'Start new chat',
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(ArewaRadius.xl),
        ),
        child: const Icon(Icons.chat_bubble_outline, size: 24),
        onPressed: () {
          Navigator.push(
            context,
            MaterialPageRoute(builder: (_) => const ContactsScreen()),
          );
        },
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(
              ArewaSpacing.md,
              ArewaSpacing.md,
              ArewaSpacing.md,
              ArewaSpacing.sm,
            ),
            child: Container(
              height: 48,
              decoration: BoxDecoration(
                color: ArewaColors.darkCard,
                borderRadius: BorderRadius.circular(ArewaRadius.xl),
                border: Border.all(
                  color: ArewaColors.darkBorder,
                  width: 1,
                ),
              ),
              child: TextField(
                controller: _searchController,
                style: const TextStyle(
                  color: ArewaColors.darkTextPrimary,
                  fontSize: 14,
                ),
                decoration: InputDecoration(
                  prefixIcon: const Icon(
                    Icons.search,
                    color: ArewaColors.darkTextMuted,
                    size: 20,
                  ),
                  suffixIcon: _searchQuery.isNotEmpty
                      ? IconButton(
                          icon: const Icon(
                            Icons.clear,
                            color: ArewaColors.darkTextMuted,
                            size: 18,
                          ),
                          onPressed: () {
                            setState(() {
                              _searchController.clear();
                              _searchQuery = '';
                            });
                          },
                        )
                      : null,
                  hintText: 'Search chats or messages...',
                  hintStyle: const TextStyle(
                    color: ArewaColors.darkTextMuted,
                    fontSize: 13.5,
                  ),
                  border: InputBorder.none,
                  contentPadding: const EdgeInsets.symmetric(vertical: 12),
                  isDense: true,
                ),
                onChanged: (val) {
                  setState(() => _searchQuery = val.trim());
                },
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.only(top: ArewaSpacing.xs),
            child: SizedBox(
              height: 96,
              child: ListView.separated(
                padding:
                    const EdgeInsets.symmetric(horizontal: ArewaSpacing.md),
                scrollDirection: Axis.horizontal,
                itemCount: statusHighlights.length,
                separatorBuilder: (_, __) =>
                    const SizedBox(width: ArewaSpacing.sm),
                itemBuilder: (context, index) {
                  final item = statusHighlights[index];
                  return _StatusHighlight(
                    title: item.title,
                    isMine: item.isMine,
                    isOnline: item.isOnline,
                    isMuted: item.isMuted,
                    accentColor: item.accentColor,
                    avatarText: item.avatarText,
                  );
                },
              ),
            ),
          ),
          const SizedBox(height: ArewaSpacing.sm),
          Expanded(
            child: filteredConversations.isEmpty
                ? Center(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Icon(
                          Icons.forum_outlined,
                          size: 48,
                          color: ArewaColors.darkTextMuted,
                        ),
                        const SizedBox(height: ArewaSpacing.md),
                        Text(
                          _searchQuery.isEmpty
                              ? 'No conversations yet'
                              : 'No matching chats found',
                          style: const TextStyle(
                            color: ArewaColors.darkTextSecondary,
                            fontSize: 15,
                            fontWeight: FontWeight.w500,
                          ),
                        ),
                        const SizedBox(height: 6),
                        const Text(
                          'Connect with people from Discover or Contacts to start chatting.',
                          textAlign: TextAlign.center,
                          style: TextStyle(
                            color: ArewaColors.darkTextMuted,
                            fontSize: 13,
                          ),
                        ),
                      ],
                    ),
                  )
                : ListView.separated(
                    padding: const EdgeInsets.only(bottom: ArewaSpacing.xl),
                    itemCount: filteredConversations.length,
                    separatorBuilder: (_, __) => const Divider(
                      color: ArewaColors.darkBorder,
                      height: 1,
                      indent: 72,
                    ),
                    itemBuilder: (context, index) {
                      final item = filteredConversations[index];
                      return Container(
                        margin: const EdgeInsets.symmetric(
                          horizontal: ArewaSpacing.md,
                        ),
                        decoration: BoxDecoration(
                          color: item.unreadCount > 0
                              ? ArewaColors.darkCard
                              : ArewaColors.darkBackground,
                          borderRadius: BorderRadius.circular(ArewaRadius.xl),
                          border: Border.all(
                            color: item.unreadCount > 0
                                ? ArewaColors.darkBorder
                                : Colors.transparent,
                            width: 1,
                          ),
                        ),
                        child: ListTile(
                          contentPadding: const EdgeInsets.symmetric(
                            horizontal: ArewaSpacing.md,
                            vertical: 4,
                          ),
                          leading: Stack(
                            children: [
                              CircleAvatar(
                                radius: 24,
                                backgroundColor: item.isGroup
                                    ? ArewaColors.primary600
                                    : ArewaColors.primary700,
                                backgroundImage: item.avatarUrl != null
                                    ? NetworkImage(item.avatarUrl!)
                                    : null,
                                child: item.avatarUrl == null
                                    ? item.isGroup
                                        ? const Icon(Icons.group,
                                            color: ArewaColors.accent500,
                                            size: 22)
                                        : Text(
                                            item.title.isNotEmpty
                                                ? item.title[0].toUpperCase()
                                                : 'U',
                                            style: const TextStyle(
                                              color: ArewaColors.accent500,
                                              fontWeight: FontWeight.bold,
                                              fontSize: 18,
                                            ),
                                          )
                                    : null,
                              ),
                              if (!item.isGroup && item.isOnline)
                                Positioned(
                                  right: 0,
                                  bottom: 0,
                                  child: Container(
                                    width: 12,
                                    height: 12,
                                    decoration: BoxDecoration(
                                      color: ArewaColors.success,
                                      shape: BoxShape.circle,
                                      border: Border.all(
                                          color: ArewaColors.darkBackground,
                                          width: 2),
                                    ),
                                  ),
                                ),
                            ],
                          ),
                          title: Row(
                            children: [
                              Expanded(
                                child: Row(
                                  children: [
                                    Flexible(
                                      child: Text(
                                        item.title,
                                        style: TextStyle(
                                          color: ArewaColors.darkTextPrimary,
                                          fontWeight: item.unreadCount > 0
                                              ? FontWeight.w700
                                              : FontWeight.w600,
                                          fontSize: 15,
                                        ),
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                      ),
                                    ),
                                    if (item.isGroup) ...[
                                      const SizedBox(width: 6),
                                      Container(
                                        padding: const EdgeInsets.symmetric(
                                          horizontal: 5,
                                          vertical: 1,
                                        ),
                                        decoration: BoxDecoration(
                                          color: ArewaColors.primary600,
                                          borderRadius:
                                              BorderRadius.circular(4),
                                          border: Border.all(
                                            color: ArewaColors.darkBorder,
                                            width: 1,
                                          ),
                                        ),
                                        child: const Text(
                                          'Group',
                                          style: TextStyle(
                                            color: ArewaColors.accent500,
                                            fontSize: 9,
                                            fontWeight: FontWeight.bold,
                                          ),
                                        ),
                                      ),
                                    ],
                                  ],
                                ),
                              ),
                              if (item.lastMessageTime != null)
                                Text(
                                  item.lastMessageTime!,
                                  style: TextStyle(
                                    color: item.unreadCount > 0
                                        ? ArewaColors.accent500
                                        : ArewaColors.darkTextMuted,
                                    fontSize: 12,
                                    fontWeight: item.unreadCount > 0
                                        ? FontWeight.w600
                                        : FontWeight.normal,
                                  ),
                                ),
                            ],
                          ),
                          subtitle: Row(
                            children: [
                              Expanded(
                                child: Text(
                                  item.lastMessagePreview ?? 'No messages yet',
                                  style: TextStyle(
                                    color: item.unreadCount > 0
                                        ? ArewaColors.darkTextPrimary
                                        : ArewaColors.darkTextSecondary,
                                    fontSize: 13.5,
                                    fontWeight: item.unreadCount > 0
                                        ? FontWeight.w500
                                        : FontWeight.normal,
                                  ),
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                ),
                              ),
                              if (item.unreadCount > 0)
                                Container(
                                  margin: const EdgeInsets.only(left: 6),
                                  padding: const EdgeInsets.symmetric(
                                      horizontal: 7, vertical: 2),
                                  decoration: BoxDecoration(
                                    color: ArewaColors.accent500,
                                    borderRadius: BorderRadius.circular(10),
                                  ),
                                  child: Text(
                                    '${item.unreadCount}',
                                    style: const TextStyle(
                                      color: ArewaColors.primary900,
                                      fontWeight: FontWeight.bold,
                                      fontSize: 11,
                                    ),
                                  ),
                                ),
                            ],
                          ),
                          onTap: () {
                            if (item.isGroup) {
                              Navigator.push(
                                context,
                                MaterialPageRoute(
                                  builder: (_) => GroupChatScreen(
                                    conversationId: item.id,
                                    title: item.title,
                                    initialMemberCount: item.memberCount,
                                    myRole: item.myRole,
                                  ),
                                ),
                              );
                            } else {
                              Navigator.push(
                                context,
                                MaterialPageRoute(
                                  builder: (_) => DirectChatScreen(
                                    conversationId: item.id,
                                    participantUserId: item.participantUserId,
                                    participantName: item.title,
                                    participantHandle: item.handle,
                                    participantAvatarUrl: item.avatarUrl,
                                    isOnline: item.isOnline,
                                  ),
                                ),
                              );
                            }
                          },
                        ),
                      );
                    },
                  ),
          ),
        ],
      ),
    );
  }
}

class _StatusHighlight extends StatelessWidget {
  final String title;
  final bool isMine;
  final bool isOnline;
  final bool isMuted;
  final Color accentColor;
  final String? avatarText;

  const _StatusHighlight({
    required this.title,
    this.isMine = false,
    this.isOnline = false,
    this.isMuted = false,
    required this.accentColor,
    this.avatarText,
  });

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: 72,
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Stack(
            alignment: Alignment.bottomRight,
            children: [
              Container(
                padding: const EdgeInsets.all(2),
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  border: Border.all(
                    color: isMuted
                        ? ArewaColors.darkTextMuted
                        : ArewaColors.accent500,
                    width: isMuted ? 1 : 2,
                  ),
                ),
                child: CircleAvatar(
                  radius: 26,
                  backgroundColor: accentColor,
                  child: isMine
                      ? const Icon(Icons.add,
                          color: ArewaColors.accent500, size: 22)
                      : Text(
                          avatarText ?? title.substring(0, 1).toUpperCase(),
                          style: const TextStyle(
                            color: ArewaColors.accent500,
                            fontWeight: FontWeight.bold,
                            fontSize: 16,
                          ),
                        ),
                ),
              ),
              if (isOnline)
                Positioned(
                  right: 0,
                  bottom: 0,
                  child: Container(
                    width: 10,
                    height: 10,
                    decoration: BoxDecoration(
                      color: ArewaColors.success,
                      shape: BoxShape.circle,
                      border: Border.all(
                          color: ArewaColors.darkBackground, width: 2),
                    ),
                  ),
                ),
            ],
          ),
          const SizedBox(height: 8),
          Text(
            title,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            textAlign: TextAlign.center,
            style: const TextStyle(
              color: ArewaColors.darkTextPrimary,
              fontSize: 11,
              fontWeight: FontWeight.w500,
            ),
          ),
        ],
      ),
    );
  }
}
