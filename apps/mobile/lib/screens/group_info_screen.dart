import 'package:flutter/material.dart';
import '../design_system/tokens.dart';

enum GroupRoleMobile { owner, admin, member }

class GroupMemberItemMobile {
  final String userId;
  final String fullName;
  final String handle;
  GroupRoleMobile role;
  final bool isMe;

  GroupMemberItemMobile({
    required this.userId,
    required this.fullName,
    required this.handle,
    required this.role,
    this.isMe = false,
  });
}

class GroupInfoScreen extends StatefulWidget {
  final String groupId;
  final String initialTitle;
  final String? initialDescription;
  final GroupRoleMobile myRole;

  const GroupInfoScreen({
    Key? key,
    required this.groupId,
    required this.initialTitle,
    this.initialDescription,
    required this.myRole,
  }) : super(key: key);

  @override
  State<GroupInfoScreen> createState() => _GroupInfoScreenState();
}

class _GroupInfoScreenState extends State<GroupInfoScreen> {
  late String _title;
  late String _description;
  late GroupRoleMobile _myRole;

  bool _onlyAdminsCanPost = false;
  bool _onlyAdminsCanInvite = false;
  bool _onlyAdminsCanEditInfo = false;

  late List<GroupMemberItemMobile> _members;

  @override
  void initState() {
    super.initState();
    _title = widget.initialTitle;
    _description = widget.initialDescription ?? 'Community collaboration & technology updates across Arewa.';
    _myRole = widget.myRole;

    _members = [
      GroupMemberItemMobile(
        userId: 'u-1111',
        fullName: 'Ahmad Bello',
        handle: 'abello',
        role: GroupRoleMobile.owner,
        isMe: _myRole == GroupRoleMobile.owner,
      ),
      GroupMemberItemMobile(
        userId: 'u-2222',
        fullName: 'Fatima Zahra',
        handle: 'fzahra',
        role: GroupRoleMobile.admin,
        isMe: _myRole == GroupRoleMobile.admin,
      ),
      GroupMemberItemMobile(
        userId: 'u-3333',
        fullName: 'Usman Danfodio',
        handle: 'udanfodio',
        role: GroupRoleMobile.member,
        isMe: _myRole == GroupRoleMobile.member,
      ),
      GroupMemberItemMobile(
        userId: 'u-4444',
        fullName: 'Zainab Kabir',
        handle: 'zkabir',
        role: GroupRoleMobile.member,
      ),
    ];
  }

  bool get _canEditSettings => _myRole == GroupRoleMobile.owner || _myRole == GroupRoleMobile.admin;

  void _promoteMember(GroupMemberItemMobile member) {
    setState(() {
      member.role = GroupRoleMobile.admin;
    });
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text('${member.fullName} is now an Admin')),
    );
  }

  void _demoteMember(GroupMemberItemMobile member) {
    setState(() {
      member.role = GroupRoleMobile.member;
    });
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text('${member.fullName} was demoted to Member')),
    );
  }

  void _removeMember(GroupMemberItemMobile member) {
    setState(() {
      _members.removeWhere((m) => m.userId == member.userId);
    });
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text('${member.fullName} was removed from group')),
    );
  }

  void _transferOwnership(GroupMemberItemMobile member) {
    setState(() {
      for (var m in _members) {
        if (m.role == GroupRoleMobile.owner) {
          m.role = GroupRoleMobile.admin;
        }
      }
      member.role = GroupRoleMobile.owner;
      _myRole = GroupRoleMobile.admin;
    });
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text('Ownership transferred to ${member.fullName}')),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: ArewaColors.darkBackground,
      appBar: AppBar(
        backgroundColor: ArewaColors.darkCard,
        elevation: 0,
        title: const Text('Group Info', style: TextStyle(color: ArewaColors.darkTextPrimary, fontSize: 16)),
        leading: IconButton(
          icon: const Icon(Icons.arrow_back, color: ArewaColors.darkTextSecondary),
          onPressed: () => Navigator.pop(context),
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.all(ArewaSpacing.md),
        children: [
          // Header Card
          Center(
            child: Column(
              children: [
                Container(
                  width: 72,
                  height: 72,
                  decoration: BoxDecoration(
                    color: ArewaColors.primary600,
                    shape: BoxShape.circle,
                    border: Border.all(color: ArewaColors.accent500.withValues(alpha: 0.5), width: 2),
                  ),
                  child: const Center(
                    child: Icon(Icons.group, color: ArewaColors.accent500, size: 36),
                  ),
                ),
                const SizedBox(height: ArewaSpacing.sm),
                Text(
                  _title,
                  style: const TextStyle(
                    color: ArewaColors.darkTextPrimary,
                    fontSize: 18,
                    fontWeight: FontWeight.bold,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  '${_members.length} participants',
                  style: const TextStyle(color: ArewaColors.darkTextMuted, fontSize: 12),
                ),
                const SizedBox(height: ArewaSpacing.sm),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: ArewaSpacing.md, vertical: ArewaSpacing.sm),
                  decoration: BoxDecoration(
                    color: ArewaColors.darkCard,
                    borderRadius: BorderRadius.circular(ArewaRadius.md),
                    border: Border.all(color: ArewaColors.darkBorder),
                  ),
                  child: Text(
                    _description,
                    textAlign: TextAlign.center,
                    style: const TextStyle(color: ArewaColors.darkTextSecondary, fontSize: 13),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: ArewaSpacing.lg),

          // Group Permissions / Settings (Admin Only)
          if (_canEditSettings) ...[
            const Text(
              'GROUP PERMISSIONS',
              style: TextStyle(
                color: ArewaColors.accent500,
                fontSize: 11,
                fontWeight: FontWeight.bold,
                letterSpacing: 1.0,
              ),
            ),
            const SizedBox(height: ArewaSpacing.xs),
            Container(
              decoration: BoxDecoration(
                color: ArewaColors.darkCard,
                borderRadius: BorderRadius.circular(ArewaRadius.md),
                border: Border.all(color: ArewaColors.darkBorder),
              ),
              child: Column(
                children: [
                  SwitchListTile(
                    title: const Text('Only Admins Can Post', style: TextStyle(color: ArewaColors.darkTextPrimary, fontSize: 13)),
                    subtitle: const Text('Standard members cannot send messages', style: TextStyle(color: ArewaColors.darkTextMuted, fontSize: 11)),
                    value: _onlyAdminsCanPost,
                    activeThumbColor: ArewaColors.accent500,
                    onChanged: (val) => setState(() => _onlyAdminsCanPost = val),
                  ),
                  const Divider(color: ArewaColors.darkBorder, height: 1),
                  SwitchListTile(
                    title: const Text('Only Admins Can Invite', style: TextStyle(color: ArewaColors.darkTextPrimary, fontSize: 13)),
                    subtitle: const Text('Standard members cannot add new participants', style: TextStyle(color: ArewaColors.darkTextMuted, fontSize: 11)),
                    value: _onlyAdminsCanInvite,
                    activeThumbColor: ArewaColors.accent500,
                    onChanged: (val) => setState(() => _onlyAdminsCanInvite = val),
                  ),
                  const Divider(color: ArewaColors.darkBorder, height: 1),
                  SwitchListTile(
                    title: const Text('Only Admins Can Edit Info', style: TextStyle(color: ArewaColors.darkTextPrimary, fontSize: 13)),
                    subtitle: const Text('Lock group name, icon and description', style: TextStyle(color: ArewaColors.darkTextMuted, fontSize: 11)),
                    value: _onlyAdminsCanEditInfo,
                    activeThumbColor: ArewaColors.accent500,
                    onChanged: (val) => setState(() => _onlyAdminsCanEditInfo = val),
                  ),
                ],
              ),
            ),
            const SizedBox(height: ArewaSpacing.lg),
          ],

          // Participants Section
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Text(
                'PARTICIPANTS',
                style: TextStyle(
                  color: ArewaColors.accent500,
                  fontSize: 11,
                  fontWeight: FontWeight.bold,
                  letterSpacing: 1.0,
                ),
              ),
              Text(
                '${_members.length}',
                style: const TextStyle(color: ArewaColors.darkTextMuted, fontSize: 12),
              ),
            ],
          ),
          const SizedBox(height: ArewaSpacing.xs),

          Container(
            decoration: BoxDecoration(
              color: ArewaColors.darkCard,
              borderRadius: BorderRadius.circular(ArewaRadius.md),
              border: Border.all(color: ArewaColors.darkBorder),
            ),
            child: ListView.separated(
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              itemCount: _members.length,
              separatorBuilder: (_, __) => const Divider(color: ArewaColors.darkBorder, height: 1),
              itemBuilder: (context, index) {
                final member = _members[index];
                final isOwner = member.role == GroupRoleMobile.owner;
                final isAdmin = member.role == GroupRoleMobile.admin;

                return ListTile(
                  leading: CircleAvatar(
                    backgroundColor: ArewaColors.primary600,
                    child: Text(
                      member.fullName[0],
                      style: const TextStyle(color: ArewaColors.accent500, fontWeight: FontWeight.bold),
                    ),
                  ),
                  title: Row(
                    children: [
                      Text(
                        member.fullName,
                        style: const TextStyle(color: ArewaColors.darkTextPrimary, fontSize: 14, fontWeight: FontWeight.w600),
                      ),
                      if (member.isMe) ...[
                        const SizedBox(width: 6),
                        const Text('(You)', style: TextStyle(color: ArewaColors.darkTextMuted, fontSize: 11)),
                      ],
                    ],
                  ),
                  subtitle: Text('@${member.handle}', style: const TextStyle(color: ArewaColors.darkTextMuted, fontSize: 12)),
                  trailing: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                        decoration: BoxDecoration(
                          color: isOwner
                              ? ArewaColors.accent500.withValues(alpha: 0.2)
                              : isAdmin
                                  ? ArewaColors.primary600.withValues(alpha: 0.3)
                                  : Colors.transparent,
                          borderRadius: BorderRadius.circular(ArewaRadius.sm),
                          border: Border.all(
                            color: isOwner
                                ? ArewaColors.accent500
                                : isAdmin
                                    ? ArewaColors.primary400
                                    : ArewaColors.darkBorder,
                          ),
                        ),
                        child: Text(
                          isOwner ? 'Owner' : isAdmin ? 'Admin' : 'Member',
                          style: TextStyle(
                            color: isOwner
                                ? ArewaColors.accent500
                                : isAdmin
                                    ? ArewaColors.primary200
                                    : ArewaColors.darkTextMuted,
                            fontSize: 10,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                      ),
                      if (_canEditSettings && !member.isMe && !isOwner)
                        PopupMenuButton<String>(
                          icon: const Icon(Icons.more_vert, color: ArewaColors.darkTextSecondary, size: 18),
                          color: ArewaColors.darkCard,
                          onSelected: (action) {
                            if (action == 'promote') _promoteMember(member);
                            if (action == 'demote') _demoteMember(member);
                            if (action == 'remove') _removeMember(member);
                            if (action == 'transfer') _transferOwnership(member);
                          },
                          itemBuilder: (ctx) => [
                            if (!isAdmin)
                              const PopupMenuItem(value: 'promote', child: Text('Make Group Admin', style: TextStyle(color: ArewaColors.darkTextPrimary, fontSize: 13))),
                            if (isAdmin && !isOwner)
                              const PopupMenuItem(value: 'demote', child: Text('Dismiss as Admin', style: TextStyle(color: ArewaColors.darkTextPrimary, fontSize: 13))),
                            if (_myRole == GroupRoleMobile.owner)
                              const PopupMenuItem(value: 'transfer', child: Text('Transfer Ownership', style: TextStyle(color: ArewaColors.accent500, fontSize: 13))),
                            const PopupMenuItem(value: 'remove', child: Text('Remove from Group', style: TextStyle(color: ArewaColors.error, fontSize: 13))),
                          ],
                        ),
                    ],
                  ),
                );
              },
            ),
          ),
          const SizedBox(height: ArewaSpacing.xl),

          // Leave / Exit Group Button
          ElevatedButton.icon(
            icon: const Icon(Icons.exit_to_app, color: ArewaColors.error, size: 18),
            label: const Text('Exit Group', style: TextStyle(color: ArewaColors.error, fontWeight: FontWeight.bold)),
            style: ElevatedButton.styleFrom(
              backgroundColor: ArewaColors.darkCard,
              padding: const EdgeInsets.symmetric(vertical: ArewaSpacing.md),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(ArewaRadius.md),
                side: const BorderSide(color: ArewaColors.error),
              ),
            ),
            onPressed: () {
              Navigator.pop(context);
              Navigator.pop(context);
            },
          ),
        ],
      ),
    );
  }
}
