import 'package:flutter/material.dart';
import '../design_system/tokens.dart';

enum RelationshipStatusMobile {
  none,
  pendingOutgoing,
  pendingIncoming,
  accepted,
  declined,
  blocked,
}

enum ReportCategoryMobile {
  spam,
  harassment,
  inappropriateContent,
  impersonation,
  suspiciousActivity,
  other,
}

class MobileContact {
  final String id;
  final String userId;
  final String fullName;
  final String handle;
  final String? avatarUrl;
  final String? bio;
  final String? statusMessage;
  final String? phoneNumber;
  final bool isVerified;
  RelationshipStatusMobile status;
  final bool isOnline;

  MobileContact({
    required this.id,
    required this.userId,
    required this.fullName,
    required this.handle,
    this.avatarUrl,
    this.bio,
    this.statusMessage,
    this.phoneNumber,
    this.isVerified = false,
    required this.status,
    this.isOnline = true,
  });
}

class MobileBlockRecord {
  final String id;
  final String blockedUserId;
  final String fullName;
  final String handle;
  final String? reason;
  final DateTime blockedAt;

  MobileBlockRecord({
    required this.id,
    required this.blockedUserId,
    required this.fullName,
    required this.handle,
    this.reason,
    required this.blockedAt,
  });
}

class ContactsScreen extends StatefulWidget {
  const ContactsScreen({super.key});

  @override
  State<ContactsScreen> createState() => _ContactsScreenState();
}

class _ContactsScreenState extends State<ContactsScreen> with SingleTickerProviderStateMixin {
  late TabController _tabController;

  final TextEditingController _searchController = TextEditingController();
  bool _isSearching = false;
  List<MobileContact> _searchResults = [];

  // In-memory contact state matching server
  final List<MobileContact> _contacts = [
    MobileContact(
      id: 'rel_001',
      userId: 'a2222222-2222-4222-8222-222222222222',
      fullName: 'Abubakar Sadiq',
      handle: 'abubakar_sadiq',
      bio: 'Operations and Systems Administrator at ArewaLink.',
      statusMessage: 'Overseeing operations & security',
      phoneNumber: '+2348023456789',
      isVerified: true,
      status: RelationshipStatusMobile.accepted,
      isOnline: true,
    ),
    MobileContact(
      id: 'rel_002',
      userId: 'a3333333-3333-4333-8333-333333333333',
      fullName: 'Fatima Bello',
      handle: 'fatima_bello',
      bio: 'Digital artist & product designer in Kaduna.',
      statusMessage: 'Tsara abubuwa masu kayatarwa 🎨',
      phoneNumber: '+2348034567890',
      isVerified: false,
      status: RelationshipStatusMobile.accepted,
      isOnline: false,
    ),
  ];

  final List<MobileContact> _incomingRequests = [
    MobileContact(
      id: 'rel_req_inc_1',
      userId: 'a4444444-4444-4444-8444-444444444444',
      fullName: 'Ibrahim Danbatta',
      handle: 'ibrahim_danbatta',
      bio: 'Fintech enthusiast & trader in Kano.',
      statusMessage: 'Kasuwanci da fasaha 🚀',
      phoneNumber: '+2348045678901',
      isVerified: false,
      status: RelationshipStatusMobile.pendingIncoming,
      isOnline: true,
    ),
  ];

  final List<MobileContact> _outgoingRequests = [
    MobileContact(
      id: 'rel_req_out_1',
      userId: 'a5555555-5555-4555-8555-555555555555',
      fullName: 'Zainab Kabir',
      handle: 'zainab_k',
      bio: 'Medical doctor & public health advocate in Zaria.',
      statusMessage: 'Lafiya uwar jiki 🩺',
      phoneNumber: '+2348056789012',
      isVerified: true,
      status: RelationshipStatusMobile.pendingOutgoing,
      isOnline: false,
    ),
  ];

  final List<MobileBlockRecord> _blockedUsers = [
    MobileBlockRecord(
      id: 'blk_001',
      blockedUserId: 'a6666666-6666-4666-8666-666666666666',
      fullName: 'Spam Account',
      handle: 'unverified_promoter',
      reason: 'Unsolicited commercial advertisements',
      blockedAt: DateTime.now().subtract(const Duration(days: 3)),
    ),
  ];

  final List<MobileContact> _discoverableCatalog = [
    MobileContact(
      id: 'cat_001',
      userId: 'a7777777-7777-4777-8777-777777777777',
      fullName: 'Usman Garba',
      handle: 'usman_garba',
      bio: 'Agritech researcher & developer in Sokoto.',
      statusMessage: 'Noma da fasaha 🌾',
      phoneNumber: '+2348067890123',
      isVerified: true,
      status: RelationshipStatusMobile.none,
      isOnline: true,
    ),
    MobileContact(
      id: 'cat_002',
      userId: 'a8888888-8888-4888-8888-888888888888',
      fullName: 'Hadiza Aliyu',
      handle: 'hadiza_aliyu',
      bio: 'Community builder & educator in Maiduguri.',
      statusMessage: 'Ilmi haske ne 💡',
      phoneNumber: '+2348078901234',
      isVerified: false,
      status: RelationshipStatusMobile.none,
      isOnline: false,
    ),
  ];

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 4, vsync: this);
  }

  @override
  void dispose() {
    _tabController.dispose();
    _searchController.dispose();
    super.dispose();
  }

  void _onSearchChanged(String query) {
    if (query.trim().isEmpty) {
      setState(() {
        _isSearching = false;
        _searchResults = [];
      });
      return;
    }

    setState(() => _isSearching = true);

    final clean = query.trim().toLowerCase().replaceAll('@', '');
    final matches = <MobileContact>[];

    for (final user in [..._contacts, ..._discoverableCatalog, ..._incomingRequests, ..._outgoingRequests]) {
      final isBlocked = _blockedUsers.any((b) => b.blockedUserId == user.userId);
      if (isBlocked) continue;

      if (user.handle.toLowerCase().contains(clean) ||
          user.fullName.toLowerCase().contains(clean) ||
          (user.phoneNumber != null && user.phoneNumber!.contains(clean))) {
        if (!matches.any((m) => m.userId == user.userId)) {
          matches.add(user);
        }
      }
    }

    setState(() {
      _searchResults = matches;
      _isSearching = false;
    });
  }

  void _sendConnectRequest(MobileContact user) {
    setState(() {
      user.status = RelationshipStatusMobile.pendingOutgoing;
      if (!_outgoingRequests.any((r) => r.userId == user.userId)) {
        _outgoingRequests.insert(0, user);
      }
    });

    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text('Connection request sent to @${user.handle}!'),
        backgroundColor: ArewaColors.primary600,
      ),
    );
  }

  void _acceptRequest(MobileContact user) {
    setState(() {
      user.status = RelationshipStatusMobile.accepted;
      _incomingRequests.removeWhere((r) => r.userId == user.userId);
      if (!_contacts.any((c) => c.userId == user.userId)) {
        _contacts.insert(0, user);
      }
    });

    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text('Connected with @${user.handle} in your address book.'),
        backgroundColor: ArewaColors.success,
      ),
    );
  }

  void _declineRequest(MobileContact user) {
    setState(() {
      user.status = RelationshipStatusMobile.none;
      _incomingRequests.removeWhere((r) => r.userId == user.userId);
    });

    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text('Connection request from @${user.handle} declined.'),
      ),
    );
  }

  void _cancelRequest(MobileContact user) {
    setState(() {
      user.status = RelationshipStatusMobile.none;
      _outgoingRequests.removeWhere((r) => r.userId == user.userId);
    });

    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text('Connection request to @${user.handle} cancelled.'),
      ),
    );
  }

  void _removeContact(MobileContact user) {
    setState(() {
      user.status = RelationshipStatusMobile.none;
      _contacts.removeWhere((c) => c.userId == user.userId);
    });

    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text('@${user.handle} removed from your contacts.'),
      ),
    );
  }

  void _blockUser(MobileContact user, String? reason) {
    setState(() {
      _contacts.removeWhere((c) => c.userId == user.userId);
      _incomingRequests.removeWhere((r) => r.userId == user.userId);
      _outgoingRequests.removeWhere((r) => r.userId == user.userId);
      _searchResults.removeWhere((s) => s.userId == user.userId);

      _blockedUsers.insert(
        0,
        MobileBlockRecord(
          id: 'blk_${DateTime.now().millisecondsSinceEpoch}',
          blockedUserId: user.userId,
          fullName: user.fullName,
          handle: user.handle,
          reason: reason,
          blockedAt: DateTime.now(),
        ),
      );
    });

    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text('User @${user.handle} has been blocked and removed.'),
        backgroundColor: ArewaColors.error,
      ),
    );
  }

  void _unblockUser(MobileBlockRecord block) {
    setState(() {
      _blockedUsers.removeWhere((b) => b.id == block.id);
    });

    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text('@${block.handle} unblocked.'),
        backgroundColor: ArewaColors.primary600,
      ),
    );
  }

  void _submitReport(MobileContact user, ReportCategoryMobile category, String explanation) {
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('Report submitted. Our moderation team will review this case shortly.'),
        backgroundColor: ArewaColors.accent500,
      ),
    );
  }

  // Modals & Bottom Sheets
  void _showProfilePreview(MobileContact user) {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(ArewaRadius.xl)),
      ),
      builder: (ctx) {
        return SafeArea(
          child: Padding(
            padding: const EdgeInsets.all(ArewaSpacing.lg),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.center,
                  children: [
                    CircleAvatar(
                      radius: 28,
                      backgroundColor: ArewaColors.primary600,
                      child: Text(
                        user.fullName.isNotEmpty ? user.fullName[0] : 'U',
                        style: const TextStyle(
                          color: ArewaColors.accent500,
                          fontWeight: FontWeight.bold,
                          fontSize: 22,
                        ),
                      ),
                    ),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Text(
                                user.fullName,
                                style: const TextStyle(
                                  fontWeight: FontWeight.bold,
                                  fontSize: 18,
                                ),
                              ),
                              if (user.isVerified) ...[
                                const SizedBox(width: 4),
                                const Icon(Icons.verified, size: 16, color: ArewaColors.success),
                              ],
                            ],
                          ),
                          Text(
                            '@${user.handle}',
                            style: const TextStyle(color: ArewaColors.darkTextSecondary, fontSize: 13),
                          ),
                        ],
                      ),
                    ),
                    IconButton(
                      icon: const Icon(Icons.close),
                      onPressed: () => Navigator.of(ctx).pop(),
                    ),
                  ],
                ),
                const SizedBox(height: 16),
                if (user.bio != null && user.bio!.isNotEmpty) ...[
                  const Text(
                    'ABOUT / BIO',
                    style: TextStyle(
                      fontSize: 10,
                      fontWeight: FontWeight.bold,
                      color: ArewaColors.darkTextMuted,
                      letterSpacing: 0.5,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(user.bio!, style: const TextStyle(fontSize: 13)),
                  const SizedBox(height: 12),
                ],
                if (user.statusMessage != null && user.statusMessage!.isNotEmpty) ...[
                  const Text(
                    'STATUS',
                    style: TextStyle(
                      fontSize: 10,
                      fontWeight: FontWeight.bold,
                      color: ArewaColors.darkTextMuted,
                      letterSpacing: 0.5,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text('"${user.statusMessage}"', style: const TextStyle(fontSize: 13, fontStyle: FontStyle.italic)),
                  const SizedBox(height: 12),
                ],
                if (user.phoneNumber != null) ...[
                  const Text(
                    'PHONE NUMBER (SHIELDED / CONTACTS)',
                    style: TextStyle(
                      fontSize: 10,
                      fontWeight: FontWeight.bold,
                      color: ArewaColors.darkTextMuted,
                      letterSpacing: 0.5,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(user.phoneNumber!, style: const TextStyle(fontSize: 13, fontFamily: 'monospace')),
                  const SizedBox(height: 12),
                ],
                const Divider(),
                const SizedBox(height: 8),

                // Contextual Relationship Actions
                if (user.status == RelationshipStatusMobile.none)
                  SizedBox(
                    width: double.infinity,
                    child: ElevatedButton.icon(
                      style: ElevatedButton.styleFrom(
                        backgroundColor: ArewaColors.primary600,
                        foregroundColor: Colors.white,
                        padding: const EdgeInsets.symmetric(vertical: 12),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(ArewaRadius.md)),
                      ),
                      icon: const Icon(Icons.person_add_alt_1, size: 18),
                      label: const Text('Add Contact / Connect', style: TextStyle(fontWeight: FontWeight.bold)),
                      onPressed: () {
                        Navigator.of(ctx).pop();
                        _sendConnectRequest(user);
                      },
                    ),
                  ),

                if (user.status == RelationshipStatusMobile.pendingIncoming)
                  Row(
                    children: [
                      Expanded(
                        child: ElevatedButton.icon(
                          style: ElevatedButton.styleFrom(
                            backgroundColor: ArewaColors.primary600,
                            foregroundColor: Colors.white,
                            padding: const EdgeInsets.symmetric(vertical: 12),
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(ArewaRadius.md)),
                          ),
                          icon: const Icon(Icons.check, size: 18),
                          label: const Text('Accept'),
                          onPressed: () {
                            Navigator.of(ctx).pop();
                            _acceptRequest(user);
                          },
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: OutlinedButton.icon(
                          style: OutlinedButton.styleFrom(
                            padding: const EdgeInsets.symmetric(vertical: 12),
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(ArewaRadius.md)),
                          ),
                          icon: const Icon(Icons.close, size: 18),
                          label: const Text('Decline'),
                          onPressed: () {
                            Navigator.of(ctx).pop();
                            _declineRequest(user);
                          },
                        ),
                      ),
                    ],
                  ),

                if (user.status == RelationshipStatusMobile.pendingOutgoing)
                  SizedBox(
                    width: double.infinity,
                    child: OutlinedButton.icon(
                      style: OutlinedButton.styleFrom(
                        foregroundColor: ArewaColors.warning,
                        side: const BorderSide(color: ArewaColors.warning),
                        padding: const EdgeInsets.symmetric(vertical: 12),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(ArewaRadius.md)),
                      ),
                      icon: const Icon(Icons.hourglass_empty, size: 18),
                      label: const Text('Request Sent — Tap to Cancel'),
                      onPressed: () {
                        Navigator.of(ctx).pop();
                        _cancelRequest(user);
                      },
                    ),
                  ),

                if (user.status == RelationshipStatusMobile.accepted)
                  Row(
                    children: [
                      Expanded(
                        child: ElevatedButton.icon(
                          style: ElevatedButton.styleFrom(
                            backgroundColor: ArewaColors.primary600,
                            foregroundColor: Colors.white,
                            padding: const EdgeInsets.symmetric(vertical: 12),
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(ArewaRadius.md)),
                          ),
                          icon: const Icon(Icons.chat_bubble_outline, size: 18),
                          label: const Text('Message (Step 06)'),
                          onPressed: () {
                            Navigator.of(ctx).pop();
                            ScaffoldMessenger.of(context).showSnackBar(
                              const SnackBar(content: Text('Messaging engine connects in Step 06.')),
                            );
                          },
                        ),
                      ),
                      const SizedBox(width: 8),
                      IconButton(
                        icon: const Icon(Icons.person_remove_outlined, color: ArewaColors.error),
                        tooltip: 'Remove Contact',
                        onPressed: () {
                          Navigator.of(ctx).pop();
                          _removeContact(user);
                        },
                      ),
                    ],
                  ),

                const SizedBox(height: 12),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                  children: [
                    TextButton.icon(
                      style: TextButton.styleFrom(foregroundColor: ArewaColors.error),
                      icon: const Icon(Icons.block, size: 16),
                      label: const Text('Block Account'),
                      onPressed: () {
                        Navigator.of(ctx).pop();
                        _showBlockDialog(user);
                      },
                    ),
                    TextButton.icon(
                      style: TextButton.styleFrom(foregroundColor: ArewaColors.accent500),
                      icon: const Icon(Icons.flag_outlined, size: 16),
                      label: const Text('Report Account'),
                      onPressed: () {
                        Navigator.of(ctx).pop();
                        _showReportDialog(user);
                      },
                    ),
                  ],
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  void _showBlockDialog(MobileContact user) {
    final reasonController = TextEditingController();
    showDialog(
      context: context,
      builder: (ctx) {
        return AlertDialog(
          title: Row(
            children: [
              const Icon(Icons.block, color: ArewaColors.error, size: 20),
              const SizedBox(width: 8),
              Text('Block @${user.handle}?'),
            ],
          ),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Blocking will sever all contact relationships immediately. They will not be able to find your profile, see your online status, or send connection requests.',
                style: TextStyle(fontSize: 12, color: ArewaColors.darkTextSecondary),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: reasonController,
                decoration: const InputDecoration(
                  labelText: 'Optional reason',
                  hintText: 'e.g. spam, harassment...',
                  border: OutlineInputBorder(),
                ),
              ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(ctx).pop(),
              child: const Text('Cancel'),
            ),
            ElevatedButton(
              style: ElevatedButton.styleFrom(backgroundColor: ArewaColors.error),
              onPressed: () {
                Navigator.of(ctx).pop();
                _blockUser(user, reasonController.text.trim());
              },
              child: const Text('Confirm Block', style: TextStyle(color: Colors.white)),
            ),
          ],
        );
      },
    );
  }

  void _showReportDialog(MobileContact user) {
    ReportCategoryMobile selectedCategory = ReportCategoryMobile.spam;
    final explanationController = TextEditingController();

    showDialog(
      context: context,
      builder: (ctx) {
        return StatefulBuilder(
          builder: (context, setDialogState) {
            return AlertDialog(
              title: Row(
                children: [
                  const Icon(Icons.flag_outlined, color: ArewaColors.accent500, size: 20),
                  const SizedBox(width: 8),
                  Text('Report @${user.handle}'),
                ],
              ),
              content: SingleChildScrollView(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Reports are treated with strict confidentiality and reviewed by ArewaLink safety operations.',
                      style: TextStyle(fontSize: 12, color: ArewaColors.darkTextSecondary),
                    ),
                    const SizedBox(height: 14),
                    const Text('Reason Category:', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12)),
                    const SizedBox(height: 6),
                    DropdownButtonFormField<ReportCategoryMobile>(
                      initialValue: selectedCategory,
                      isExpanded: true,
                      decoration: const InputDecoration(
                        border: OutlineInputBorder(),
                        contentPadding: EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                      ),
                      items: const [
                        DropdownMenuItem(
                          value: ReportCategoryMobile.spam,
                          child: Text('Spam or Commercial Solicitation', style: TextStyle(fontSize: 12)),
                        ),
                        DropdownMenuItem(
                          value: ReportCategoryMobile.harassment,
                          child: Text('Harassment or Bullying', style: TextStyle(fontSize: 12)),
                        ),
                        DropdownMenuItem(
                          value: ReportCategoryMobile.inappropriateContent,
                          child: Text('Inappropriate Content', style: TextStyle(fontSize: 12)),
                        ),
                        DropdownMenuItem(
                          value: ReportCategoryMobile.impersonation,
                          child: Text('Impersonation or Fake Account', style: TextStyle(fontSize: 12)),
                        ),
                        DropdownMenuItem(
                          value: ReportCategoryMobile.suspiciousActivity,
                          child: Text('Suspicious Financial Activity', style: TextStyle(fontSize: 12)),
                        ),
                        DropdownMenuItem(
                          value: ReportCategoryMobile.other,
                          child: Text('Other Violation', style: TextStyle(fontSize: 12)),
                        ),
                      ],
                      onChanged: (val) {
                        if (val != null) {
                          setDialogState(() => selectedCategory = val);
                        }
                      },
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: explanationController,
                      maxLines: 3,
                      decoration: const InputDecoration(
                        labelText: 'Additional details (optional)',
                        border: OutlineInputBorder(),
                      ),
                    ),
                  ],
                ),
              ),
              actions: [
                TextButton(
                  onPressed: () => Navigator.of(ctx).pop(),
                  child: const Text('Cancel'),
                ),
                ElevatedButton(
                  style: ElevatedButton.styleFrom(backgroundColor: ArewaColors.primary600),
                  onPressed: () {
                    Navigator.of(ctx).pop();
                    _submitReport(user, selectedCategory, explanationController.text.trim());
                  },
                  child: const Text('Submit Report', style: TextStyle(color: Colors.white)),
                ),
              ],
            );
          },
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Container(
          padding: const EdgeInsets.symmetric(vertical: ArewaSpacing.sm),
          color: ArewaColors.darkCard,
          child: TabBar(
            controller: _tabController,
            isScrollable: true,
            labelColor: ArewaColors.primary500,
            indicatorColor: ArewaColors.accent500,
            indicatorWeight: 2,
            unselectedLabelColor: ArewaColors.darkTextSecondary,
            tabs: [
              Tab(
                child: Row(
                  children: [
                    const Icon(Icons.people_alt_outlined, size: 16),
                    const SizedBox(width: 6),
                    Text('Contacts (${_contacts.length})'),
                  ],
                ),
              ),
              Tab(
                child: Row(
                  children: [
                    const Icon(Icons.pending_actions_outlined, size: 16),
                    const SizedBox(width: 6),
                    Text('Requests'),
                    if (_incomingRequests.isNotEmpty) ...[
                      const SizedBox(width: 6),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                        decoration: BoxDecoration(
                          color: ArewaColors.accent500,
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: Text(
                          '${_incomingRequests.length}',
                          style: const TextStyle(color: Colors.black, fontSize: 10, fontWeight: FontWeight.bold),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
              const Tab(
                child: Row(
                  children: [
                    Icon(Icons.search, size: 16, color: ArewaColors.accent500),
                    SizedBox(width: 6),
                    Text('Discover'),
                  ],
                ),
              ),
              Tab(
                child: Row(
                  children: [
                    const Icon(Icons.block_outlined, size: 16),
                    const SizedBox(width: 6),
                    Text('Blocked (${_blockedUsers.length})'),
                  ],
                ),
              ),
            ],
          ),
        ),
        Expanded(
          child: TabBarView(
            controller: _tabController,
            children: [
              _buildAllContactsTab(),
              _buildRequestsTab(),
              _buildDiscoverTab(),
              _buildBlockedTab(),
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildAllContactsTab() {
    if (_contacts.isEmpty) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(32.0),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Container(
                width: 72,
                height: 72,
                decoration: BoxDecoration(
                  color: ArewaColors.primary50,
                  borderRadius: BorderRadius.circular(ArewaRadius.xl),
                  border: Border.all(color: ArewaColors.primary100),
                ),
                child: const Icon(Icons.people_outline, size: 36, color: ArewaColors.primary600),
              ),
              const SizedBox(height: 16),
              const Text('No Contacts Yet', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
              const SizedBox(height: 6),
              const Text(
                'Search for users across ArewaLink by @handle or name in the Discover tab.',
                textAlign: TextAlign.center,
                style: TextStyle(fontSize: 12, color: ArewaColors.darkTextSecondary),
              ),
              const SizedBox(height: 16),
              ElevatedButton.icon(
                style: ElevatedButton.styleFrom(
                  backgroundColor: ArewaColors.primary600,
                  padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(ArewaRadius.md)),
                ),
                icon: const Icon(Icons.person_search, color: Colors.white),
                label: const Text('Discover People', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w600)),
                onPressed: () => _tabController.animateTo(2),
              ),
            ],
          ),
        ),
      );
    }

    return ListView(
      padding: const EdgeInsets.all(ArewaSpacing.md),
      children: [
        ..._contacts.map(
          (contact) => Padding(
            padding: const EdgeInsets.only(bottom: ArewaSpacing.sm),
            child: Card(
              child: InkWell(
                borderRadius: BorderRadius.circular(ArewaRadius.lg),
                onTap: () => _showProfilePreview(contact),
                child: Padding(
                  padding: const EdgeInsets.all(ArewaSpacing.md),
                  child: Row(
                    children: [
                      Stack(
                        children: [
                          CircleAvatar(
                            radius: 24,
                            backgroundColor: ArewaColors.primary600,
                            child: Text(
                              contact.fullName.isNotEmpty ? contact.fullName[0] : 'U',
                              style: const TextStyle(color: ArewaColors.accent500, fontWeight: FontWeight.bold, fontSize: 18),
                            ),
                          ),
                          if (contact.isOnline)
                            Positioned(
                              right: 0,
                              bottom: 0,
                              child: Container(
                                width: 10,
                                height: 10,
                                decoration: BoxDecoration(
                                  color: ArewaColors.success,
                                  shape: BoxShape.circle,
                                  border: Border.all(color: ArewaColors.darkBackground, width: 1.5),
                                ),
                              ),
                            ),
                        ],
                      ),
                      const SizedBox(width: ArewaSpacing.md),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                Expanded(
                                  child: Text(
                                    contact.fullName,
                                    style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 14),
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                ),
                                if (contact.isVerified) ...[
                                  const SizedBox(width: 4),
                                  const Icon(Icons.verified, size: 14, color: ArewaColors.success),
                                ],
                              ],
                            ),
                            const SizedBox(height: 2),
                            Text(
                              '@${contact.handle}',
                              style: const TextStyle(fontSize: 12, color: ArewaColors.darkTextSecondary),
                            ),
                            const SizedBox(height: 6),
                            Text(
                              contact.statusMessage ?? contact.bio ?? 'Connected via ArewaLink.',
                              style: const TextStyle(fontSize: 12, color: ArewaColors.darkTextSecondary),
                              maxLines: 2,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(width: ArewaSpacing.sm),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                        decoration: BoxDecoration(
                          color: contact.isOnline ? ArewaColors.primary50 : ArewaColors.darkBorder,
                          borderRadius: BorderRadius.circular(ArewaRadius.round),
                        ),
                        child: Text(
                          contact.isOnline ? 'Online' : 'Away',
                          style: TextStyle(
                            color: contact.isOnline ? ArewaColors.primary600 : ArewaColors.darkTextMuted,
                            fontSize: 10,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                      const SizedBox(width: ArewaSpacing.xs),
                      const Icon(Icons.chevron_right, color: ArewaColors.darkTextMuted),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildRequestsTab() {
    return ListView(
      padding: const EdgeInsets.all(ArewaSpacing.md),
      children: [
        Row(
          children: [
            Container(width: 8, height: 8, decoration: const BoxDecoration(color: ArewaColors.accent500, shape: BoxShape.circle)),
            const SizedBox(width: 8),
            Text(
              'INCOMING INVITATIONS (${_incomingRequests.length})',
              style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 11, letterSpacing: 0.5, color: ArewaColors.darkTextMuted),
            ),
          ],
        ),
        const SizedBox(height: 8),
        if (_incomingRequests.isEmpty)
          Container(
            padding: const EdgeInsets.all(ArewaSpacing.md),
            margin: const EdgeInsets.only(top: ArewaSpacing.sm),
            decoration: BoxDecoration(
              color: ArewaColors.darkCard,
              borderRadius: BorderRadius.circular(ArewaRadius.lg),
              border: Border.all(color: ArewaColors.darkBorder),
            ),
            child: const Text(
              'No pending incoming requests.',
              style: TextStyle(fontSize: 12, fontStyle: FontStyle.italic, color: ArewaColors.darkTextSecondary),
            ),
          )
        else
          ..._incomingRequests.map(
            (req) => Card(
              margin: const EdgeInsets.only(bottom: 8),
              child: Padding(
                padding: const EdgeInsets.all(12.0),
                child: Row(
                  children: [
                    CircleAvatar(
                      radius: 22,
                      backgroundColor: ArewaColors.primary600,
                      child: Text(req.fullName.isNotEmpty ? req.fullName[0] : 'U', style: const TextStyle(color: ArewaColors.accent500, fontWeight: FontWeight.bold)),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(req.fullName, style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13)),
                          Text('@${req.handle}', style: const TextStyle(fontSize: 11, color: ArewaColors.darkTextSecondary)),
                        ],
                      ),
                    ),
                    IconButton(
                      icon: const Icon(Icons.check_circle, color: ArewaColors.success),
                      tooltip: 'Accept',
                      onPressed: () => _acceptRequest(req),
                    ),
                    IconButton(
                      icon: const Icon(Icons.cancel_outlined, color: ArewaColors.error),
                      tooltip: 'Decline',
                      onPressed: () => _declineRequest(req),
                    ),
                  ],
                ),
              ),
            ),
          ),

        const SizedBox(height: 16),
        const Divider(),
        const SizedBox(height: 16),

        Row(
          children: [
            Container(width: 8, height: 8, decoration: const BoxDecoration(color: ArewaColors.darkTextMuted, shape: BoxShape.circle)),
            const SizedBox(width: 8),
            Text(
              'SENT REQUESTS (${_outgoingRequests.length})',
              style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 11, letterSpacing: 0.5, color: ArewaColors.darkTextMuted),
            ),
          ],
        ),
        const SizedBox(height: 8),
        if (_outgoingRequests.isEmpty)
          Container(
            padding: const EdgeInsets.all(ArewaSpacing.md),
            margin: const EdgeInsets.only(top: ArewaSpacing.sm),
            decoration: BoxDecoration(
              color: ArewaColors.darkCard,
              borderRadius: BorderRadius.circular(ArewaRadius.lg),
              border: Border.all(color: ArewaColors.darkBorder),
            ),
            child: const Text(
              'You have not sent any pending invitations.',
              style: TextStyle(fontSize: 12, fontStyle: FontStyle.italic, color: ArewaColors.darkTextSecondary),
            ),
          )
        else
          ..._outgoingRequests.map(
            (req) => Card(
              margin: const EdgeInsets.only(bottom: 8),
              child: ListTile(
                leading: CircleAvatar(
                  radius: 20,
                  backgroundColor: ArewaColors.primary600,
                  child: Text(req.fullName.isNotEmpty ? req.fullName[0] : 'U', style: const TextStyle(color: ArewaColors.accent500, fontWeight: FontWeight.bold)),
                ),
                title: Text(req.fullName, style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13)),
                subtitle: Text('@${req.handle} • Pending approval', style: const TextStyle(fontSize: 11, color: ArewaColors.warning)),
                trailing: TextButton(
                  style: TextButton.styleFrom(foregroundColor: ArewaColors.error),
                  child: const Text('Cancel', style: TextStyle(color: ArewaColors.error, fontSize: 12)),
                  onPressed: () => _cancelRequest(req),
                ),
              ),
            ),
          ),
      ],
    );
  }

  Widget _buildDiscoverTab() {
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(ArewaSpacing.md, ArewaSpacing.md, ArewaSpacing.md, ArewaSpacing.sm),
          child: Container(
            height: 52,
            decoration: BoxDecoration(
              color: ArewaColors.darkCard,
              borderRadius: BorderRadius.circular(ArewaRadius.lg),
              border: Border.all(color: ArewaColors.darkBorder),
            ),
            child: TextField(
              controller: _searchController,
              style: const TextStyle(color: ArewaColors.darkTextPrimary, fontSize: 14),
              decoration: InputDecoration(
                prefixIcon: const Icon(Icons.search, color: ArewaColors.accent500, size: 20),
                suffixIcon: _searchController.text.isNotEmpty
                    ? IconButton(
                        icon: const Icon(Icons.clear, color: ArewaColors.darkTextMuted),
                        onPressed: () {
                          _searchController.clear();
                          _onSearchChanged('');
                        },
                      )
                    : null,
                hintText: 'Search by @handle, full name, or phone...',
                hintStyle: const TextStyle(color: ArewaColors.darkTextMuted, fontSize: 13.5),
                border: InputBorder.none,
                contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
              ),
              onChanged: _onSearchChanged,
            ),
          ),
        ),
        if (_isSearching)
          const Padding(
            padding: EdgeInsets.all(24.0),
            child: CircularProgressIndicator(color: ArewaColors.primary600),
          )
        else if (_searchController.text.isNotEmpty && _searchResults.isEmpty)
          Padding(
            padding: const EdgeInsets.all(32.0),
            child: Column(
              children: [
                Container(
                  width: 64,
                  height: 64,
                  decoration: BoxDecoration(
                    color: ArewaColors.darkCard,
                    borderRadius: BorderRadius.circular(ArewaRadius.xl),
                    border: Border.all(color: ArewaColors.darkBorder),
                  ),
                  child: const Icon(Icons.search_off, size: 32, color: ArewaColors.darkTextMuted),
                ),
                const SizedBox(height: 12),
                Text(
                  'No users found matching "${_searchController.text}".',
                  style: const TextStyle(fontSize: 13, color: ArewaColors.darkTextSecondary),
                  textAlign: TextAlign.center,
                ),
              ],
            ),
          )
        else if (_searchController.text.isEmpty)
          Expanded(
            child: ListView(
              padding: const EdgeInsets.symmetric(horizontal: ArewaSpacing.md),
              children: [
                const Text(
                  'SUGGESTED CREATORS & LEADERS',
                  style: TextStyle(fontWeight: FontWeight.bold, fontSize: 11, letterSpacing: 0.5, color: ArewaColors.darkTextMuted),
                ),
                const SizedBox(height: 8),
                ..._discoverableCatalog.map(
                  (user) => Card(
                    margin: const EdgeInsets.only(bottom: 8),
                    child: InkWell(
                      borderRadius: BorderRadius.circular(ArewaRadius.lg),
                      onTap: () => _showProfilePreview(user),
                      child: Padding(
                        padding: const EdgeInsets.all(ArewaSpacing.md),
                        child: Row(
                          children: [
                            CircleAvatar(
                              radius: 22,
                              backgroundColor: ArewaColors.primary600,
                              child: Text(user.fullName.isNotEmpty ? user.fullName[0] : 'U', style: const TextStyle(color: ArewaColors.accent500, fontWeight: FontWeight.bold)),
                            ),
                            const SizedBox(width: ArewaSpacing.md),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      Expanded(
                                        child: Text(
                                          user.fullName,
                                          style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13),
                                          overflow: TextOverflow.ellipsis,
                                        ),
                                      ),
                                      if (user.isVerified) ...[
                                        const SizedBox(width: 4),
                                        const Icon(Icons.verified, size: 14, color: ArewaColors.success),
                                      ],
                                    ],
                                  ),
                                  const SizedBox(height: 2),
                                  Text(
                                    '@${user.handle}',
                                    style: const TextStyle(fontSize: 11, color: ArewaColors.darkTextSecondary),
                                  ),
                                ],
                              ),
                            ),
                            const SizedBox(width: ArewaSpacing.sm),
                            ElevatedButton(
                              style: ElevatedButton.styleFrom(
                                backgroundColor: ArewaColors.primary600,
                                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(ArewaRadius.md)),
                              ),
                              child: const Text('Connect', style: TextStyle(color: Colors.white, fontSize: 12)),
                              onPressed: () => _sendConnectRequest(user),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
              ],
            ),
          )
        else
          Expanded(
            child: ListView.separated(
              itemCount: _searchResults.length,
              separatorBuilder: (_, __) => const SizedBox(height: 8),
              padding: const EdgeInsets.symmetric(horizontal: ArewaSpacing.md, vertical: ArewaSpacing.sm),
              itemBuilder: (ctx, i) {
                final user = _searchResults[i];
                return Card(
                  child: InkWell(
                    borderRadius: BorderRadius.circular(ArewaRadius.lg),
                    onTap: () => _showProfilePreview(user),
                    child: Padding(
                      padding: const EdgeInsets.all(ArewaSpacing.md),
                      child: Row(
                        children: [
                          CircleAvatar(
                            radius: 22,
                            backgroundColor: ArewaColors.primary600,
                            child: Text(user.fullName.isNotEmpty ? user.fullName[0] : 'U', style: const TextStyle(color: ArewaColors.accent500, fontWeight: FontWeight.bold)),
                          ),
                          const SizedBox(width: ArewaSpacing.md),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: [
                                    Expanded(
                                      child: Text(
                                        user.fullName,
                                        style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13),
                                        overflow: TextOverflow.ellipsis,
                                      ),
                                    ),
                                    if (user.isVerified) ...[
                                      const SizedBox(width: 4),
                                      const Icon(Icons.verified, size: 14, color: ArewaColors.success),
                                    ],
                                  ],
                                ),
                                const SizedBox(height: 2),
                                Text('@${user.handle}', style: const TextStyle(fontSize: 11, color: ArewaColors.darkTextSecondary)),
                              ],
                            ),
                          ),
                          const SizedBox(width: ArewaSpacing.sm),
                          user.status == RelationshipStatusMobile.accepted
                              ? const Chip(label: Text('Connected', style: TextStyle(fontSize: 10, color: ArewaColors.success)))
                              : user.status == RelationshipStatusMobile.pendingOutgoing
                                  ? const Chip(label: Text('Sent', style: TextStyle(fontSize: 10, color: ArewaColors.warning)))
                                  : ElevatedButton(
                                      style: ElevatedButton.styleFrom(
                                        backgroundColor: ArewaColors.primary600,
                                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(ArewaRadius.md)),
                                      ),
                                      child: const Text('Connect', style: TextStyle(color: Colors.white, fontSize: 11)),
                                      onPressed: () => _sendConnectRequest(user),
                                    ),
                        ],
                      ),
                    ),
                  ),
                );
              },
            ),
          ),
      ],
    );
  }

  Widget _buildBlockedTab() {
    if (_blockedUsers.isEmpty) {
      return const Center(
        child: Padding(
          padding: EdgeInsets.all(32.0),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(Icons.shield_outlined, size: 48, color: ArewaColors.success),
              SizedBox(height: 16),
              Text('No Blocked Accounts', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
              SizedBox(height: 6),
              Text(
                'Accounts you block will appear here. Blocked users cannot discover your profile, message you, or see your activity.',
                textAlign: TextAlign.center,
                style: TextStyle(fontSize: 12, color: ArewaColors.darkTextSecondary),
              ),
            ],
          ),
        ),
      );
    }

    return ListView.separated(
      padding: const EdgeInsets.all(ArewaSpacing.md),
      itemCount: _blockedUsers.length,
      separatorBuilder: (_, __) => const SizedBox(height: 8),
      itemBuilder: (ctx, i) {
        final block = _blockedUsers[i];
        return Card(
          child: ListTile(
            leading: CircleAvatar(
              backgroundColor: ArewaColors.darkBorder,
              child: Text(block.fullName.isNotEmpty ? block.fullName[0] : 'U', style: const TextStyle(color: Colors.white)),
            ),
            title: Text(block.fullName, style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13)),
            subtitle: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('@${block.handle}', style: const TextStyle(fontSize: 11, color: ArewaColors.darkTextSecondary)),
                if (block.reason != null && block.reason!.isNotEmpty)
                  Text('Reason: ${block.reason}', style: const TextStyle(fontSize: 10, color: ArewaColors.error)),
              ],
            ),
            trailing: OutlinedButton(
              child: const Text('Unblock', style: TextStyle(fontSize: 12)),
              onPressed: () => _unblockUser(block),
            ),
          ),
        );
      },
    );
  }
}
