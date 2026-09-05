import 'package:flutter/material.dart';
import '../design_system/tokens.dart';

class EditProfileScreen extends StatefulWidget {
  const EditProfileScreen({super.key});

  @override
  State<EditProfileScreen> createState() => _EditProfileScreenState();
}

class _EditProfileScreenState extends State<EditProfileScreen> {
  final _formKey = GlobalKey<FormState>();
  late TextEditingController _nameController;
  late TextEditingController _bioController;
  late TextEditingController _statusController;
  bool _isSaving = false;

  @override
  void initState() {
    super.initState();
    _nameController = TextEditingController(text: 'Amina Yusuf');
    _bioController = TextEditingController(
      text: 'Software engineer & community lead based in Kano, Nigeria. Building high-performance software for the Sahel region.',
    );
    _statusController = TextEditingController(text: 'Ina aiki a sabon aiki 💻');
  }

  @override
  void dispose() {
    _nameController.dispose();
    _bioController.dispose();
    _statusController.dispose();
    super.dispose();
  }

  void _saveProfile() async {
    if (!_formKey.currentState!.validate()) return;

    setState(() => _isSaving = true);
    await Future.delayed(const Duration(milliseconds: 600));

    if (!mounted) return;
    setState(() => _isSaving = false);

    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('Profile updated successfully!'),
        backgroundColor: ArewaColors.success,
      ),
    );

    Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Edit Profile', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 18)),
        actions: [
          TextButton(
            onPressed: _isSaving ? null : _saveProfile,
            child: _isSaving
                ? const SizedBox(
                    width: 16,
                    height: 16,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Text(
                    'Save',
                    style: TextStyle(
                      color: ArewaColors.primary500,
                      fontWeight: FontWeight.bold,
                      fontSize: 16,
                    ),
                  ),
          ),
        ],
      ),
      body: SafeArea(
        child: Form(
          key: _formKey,
          child: ListView(
            padding: const EdgeInsets.all(ArewaSpacing.md),
            children: [
              // Avatar Change Area
              Center(
                child: Column(
                  children: [
                    Stack(
                      children: [
                        CircleAvatar(
                          radius: 46,
                          backgroundColor: ArewaColors.primary600,
                          child: const Text(
                            'AY',
                            style: TextStyle(
                              color: Colors.white,
                              fontSize: 32,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                        ),
                        Positioned(
                          bottom: 0,
                          right: 0,
                          child: InkWell(
                            onTap: () {
                              ScaffoldMessenger.of(context).showSnackBar(
                                const SnackBar(
                                  content: Text('Photo selector ready. Cloud storage integration requires environment configuration.'),
                                ),
                              );
                            },
                            child: Container(
                              padding: const EdgeInsets.all(8),
                              decoration: BoxDecoration(
                                color: ArewaColors.primary500,
                                shape: BoxShape.circle,
                                border: Border.all(
                                  color: isDark ? ArewaColors.darkBackground : ArewaColors.lightBackground,
                                  width: 2,
                                ),
                              ),
                              child: const Icon(Icons.camera_alt, size: 16, color: Colors.white),
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Text(
                      'Change Photo',
                      style: TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w600,
                        color: ArewaColors.primary500,
                      ),
                    ),
                  ],
                ),
              ),

              const SizedBox(height: ArewaSpacing.xl),

              // Full Name Field
              Text(
                'FULL NAME',
                style: TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.bold,
                  letterSpacing: 0.8,
                  color: isDark ? ArewaColors.darkTextMuted : ArewaColors.lightTextMuted,
                ),
              ),
              const SizedBox(height: 6),
              TextFormField(
                controller: _nameController,
                decoration: InputDecoration(
                  hintText: 'Enter your full name',
                  prefixIcon: const Icon(Icons.person_outline, size: 20),
                  filled: true,
                  fillColor: isDark ? ArewaColors.darkCard : ArewaColors.lightCard,
                  border: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(ArewaRadius.md),
                    borderSide: BorderSide(
                      color: isDark ? ArewaColors.darkBorder : ArewaColors.lightBorder,
                    ),
                  ),
                ),
                validator: (val) {
                  if (val == null || val.trim().isEmpty) {
                    return 'Full name is required';
                  }
                  if (val.trim().length < 2) {
                    return 'Name must be at least 2 characters';
                  }
                  return null;
                },
              ),

              const SizedBox(height: ArewaSpacing.lg),

              // Status Message Field
              Text(
                'STATUS MESSAGE',
                style: TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.bold,
                  letterSpacing: 0.8,
                  color: isDark ? ArewaColors.darkTextMuted : ArewaColors.lightTextMuted,
                ),
              ),
              const SizedBox(height: 6),
              TextFormField(
                controller: _statusController,
                maxLength: 160,
                decoration: InputDecoration(
                  hintText: 'What are you working on?',
                  prefixIcon: const Icon(Icons.chat_bubble_outline, size: 20),
                  filled: true,
                  fillColor: isDark ? ArewaColors.darkCard : ArewaColors.lightCard,
                  border: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(ArewaRadius.md),
                    borderSide: BorderSide(
                      color: isDark ? ArewaColors.darkBorder : ArewaColors.lightBorder,
                    ),
                  ),
                ),
              ),

              const SizedBox(height: ArewaSpacing.md),

              // Bio Field
              Text(
                'ABOUT / BIO',
                style: TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.bold,
                  letterSpacing: 0.8,
                  color: isDark ? ArewaColors.darkTextMuted : ArewaColors.lightTextMuted,
                ),
              ),
              const SizedBox(height: 6),
              TextFormField(
                controller: _bioController,
                maxLines: 4,
                maxLength: 300,
                decoration: InputDecoration(
                  hintText: 'Tell the ArewaLink community about yourself...',
                  filled: true,
                  fillColor: isDark ? ArewaColors.darkCard : ArewaColors.lightCard,
                  border: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(ArewaRadius.md),
                    borderSide: BorderSide(
                      color: isDark ? ArewaColors.darkBorder : ArewaColors.lightBorder,
                    ),
                  ),
                ),
              ),

              const SizedBox(height: ArewaSpacing.xl),

              // Read-only Handle & Phone Info
              Container(
                padding: const EdgeInsets.all(ArewaSpacing.md),
                decoration: BoxDecoration(
                  color: isDark ? ArewaColors.darkCard.withValues(alpha: 0.5) : ArewaColors.lightCard,
                  borderRadius: BorderRadius.circular(ArewaRadius.md),
                  border: Border.all(
                    color: isDark ? ArewaColors.darkBorder : ArewaColors.lightBorder,
                  ),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        const Icon(Icons.lock_outline, size: 16, color: ArewaColors.accent500),
                        const SizedBox(width: 6),
                        Text(
                          'Identity Details (Protected)',
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.bold,
                            color: isDark ? ArewaColors.darkTextSecondary : ArewaColors.lightTextSecondary,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Text(
                      'Username: @amina_yusuf\nPhone: +234 801 234 5678\nEmail: amina.yusuf@arewalink.ng',
                      style: TextStyle(
                        fontSize: 12,
                        color: isDark ? ArewaColors.darkTextMuted : ArewaColors.lightTextMuted,
                        height: 1.6,
                      ),
                    ),
                  ],
                ),
              ),

              const SizedBox(height: ArewaSpacing.xl),

              ElevatedButton(
                onPressed: _isSaving ? null : _saveProfile,
                style: ElevatedButton.styleFrom(
                  backgroundColor: ArewaColors.primary600,
                  padding: const EdgeInsets.symmetric(vertical: 14),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(ArewaRadius.md),
                  ),
                ),
                child: _isSaving
                    ? const SizedBox(
                        width: 20,
                        height: 20,
                        child: CircularProgressIndicator(color: Colors.white, strokeWidth: 2),
                      )
                    : const Text(
                        'Save Changes',
                        style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold),
                      ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
