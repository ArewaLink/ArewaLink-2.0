import 'package:flutter/material.dart';
import '../design_system/tokens.dart';

class AccountSecurityScreen extends StatefulWidget {
  const AccountSecurityScreen({super.key});

  @override
  State<AccountSecurityScreen> createState() => _AccountSecurityScreenState();
}

class _AccountSecurityScreenState extends State<AccountSecurityScreen> {
  final _pwdFormKey = GlobalKey<FormState>();
  final _currPwdController = TextEditingController();
  final _newPwdController = TextEditingController();
  final _confirmPwdController = TextEditingController();
  bool _isChangingPwd = false;
  bool _obscureCurr = true;
  bool _obscureNew = true;

  @override
  void dispose() {
    _currPwdController.dispose();
    _newPwdController.dispose();
    _confirmPwdController.dispose();
    super.dispose();
  }

  void _handleChangePassword() async {
    if (!_pwdFormKey.currentState!.validate()) return;

    setState(() => _isChangingPwd = true);
    await Future.delayed(const Duration(milliseconds: 600));
    if (!mounted) return;
    setState(() => _isChangingPwd = false);

    _currPwdController.clear();
    _newPwdController.clear();
    _confirmPwdController.clear();

    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('Password changed successfully. All other sessions have been revoked for your security.'),
        backgroundColor: ArewaColors.success,
      ),
    );
  }

  void _showDeactivateModal() {
    final pwdController = TextEditingController();
    final reasonController = TextEditingController();
    bool isSubmitting = false;

    showDialog(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModalState) {
          return AlertDialog(
            title: const Row(
              children: [
                Icon(Icons.pause_circle_outline, color: ArewaColors.warning),
                SizedBox(width: 8),
                Text('Deactivate Account', style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
              ],
            ),
            content: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Deactivating your account will temporarily hide your profile, chats, and discovery listings. You can reactivate anytime by logging back in.',
                    style: TextStyle(fontSize: 13, height: 1.4),
                  ),
                  const SizedBox(height: 16),
                  TextField(
                    controller: reasonController,
                    decoration: const InputDecoration(
                      labelText: 'Reason for deactivation (Optional)',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: pwdController,
                    obscureText: true,
                    decoration: const InputDecoration(
                      labelText: 'Enter your password to confirm',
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
                style: ElevatedButton.styleFrom(backgroundColor: ArewaColors.warning),
                onPressed: isSubmitting
                    ? null
                    : () async {
                        if (pwdController.text.isEmpty) {
                          ScaffoldMessenger.of(context).showSnackBar(
                            const SnackBar(content: Text('Password is required to deactivate.')),
                          );
                          return;
                        }
                        setModalState(() => isSubmitting = true);
                        await Future.delayed(const Duration(milliseconds: 600));
                        if (!mounted) return;
                        Navigator.of(ctx).pop();
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(
                            content: Text('Account deactivated. Signing out...'),
                            backgroundColor: ArewaColors.warning,
                          ),
                        );
                      },
                child: isSubmitting
                    ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2))
                    : const Text('Deactivate', style: TextStyle(color: Colors.black, fontWeight: FontWeight.bold)),
              ),
            ],
          );
        },
      ),
    );
  }

  void _showDeleteAccountModal() {
    final pwdController = TextEditingController();
    final phraseController = TextEditingController();
    bool isSubmitting = false;

    showDialog(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModalState) {
          final isPhraseMatched = phraseController.text == 'DELETE MY ACCOUNT';

          return AlertDialog(
            title: const Row(
              children: [
                Icon(Icons.delete_forever, color: ArewaColors.error),
                SizedBox(width: 8),
                Text('Delete Account', style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
              ],
            ),
            content: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: ArewaColors.error.withValues(alpha: 0.1),
                      borderRadius: BorderRadius.circular(8),
                      border: Border.all(color: ArewaColors.error.withValues(alpha: 0.3)),
                    ),
                    child: const Text(
                      'PERMANENT ACTION: A 30-day grace period will begin. If not cancelled within 30 days, your account, messages, and cryptographic keys will be purged irreversibly.',
                      style: TextStyle(fontSize: 12, color: ArewaColors.error, fontWeight: FontWeight.w600),
                    ),
                  ),
                  const SizedBox(height: 16),
                  const Text('Type "DELETE MY ACCOUNT" to confirm:', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w500)),
                  const SizedBox(height: 6),
                  TextField(
                    controller: phraseController,
                    onChanged: (_) => setModalState(() {}),
                    decoration: const InputDecoration(
                      hintText: 'DELETE MY ACCOUNT',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: pwdController,
                    obscureText: true,
                    decoration: const InputDecoration(
                      labelText: 'Your password',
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
                style: ElevatedButton.styleFrom(backgroundColor: ArewaColors.error),
                onPressed: (!isPhraseMatched || isSubmitting)
                    ? null
                    : () async {
                        if (pwdController.text.isEmpty) {
                          ScaffoldMessenger.of(context).showSnackBar(
                            const SnackBar(content: Text('Password is required.')),
                          );
                          return;
                        }
                        setModalState(() => isSubmitting = true);
                        await Future.delayed(const Duration(milliseconds: 600));
                        if (!mounted) return;
                        Navigator.of(ctx).pop();
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(
                            content: Text('Account deletion scheduled (30-day grace period started).'),
                            backgroundColor: ArewaColors.error,
                          ),
                        );
                      },
                child: isSubmitting
                    ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2))
                    : const Text('Confirm Deletion', style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold)),
              ),
            ],
          );
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Account Security', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 18)),
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(ArewaSpacing.md),
          children: [
            // Password Section
            Text(
              'CHANGE PASSWORD',
              style: TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.bold,
                letterSpacing: 0.8,
                color: isDark ? ArewaColors.darkTextMuted : ArewaColors.lightTextMuted,
              ),
            ),
            const SizedBox(height: 8),

            Form(
              key: _pwdFormKey,
              child: Container(
                padding: const EdgeInsets.all(ArewaSpacing.md),
                decoration: BoxDecoration(
                  color: isDark ? ArewaColors.darkCard : ArewaColors.lightCard,
                  borderRadius: BorderRadius.circular(ArewaRadius.md),
                  border: Border.all(
                    color: isDark ? ArewaColors.darkBorder : ArewaColors.lightBorder,
                  ),
                ),
                child: Column(
                  children: [
                    TextFormField(
                      controller: _currPwdController,
                      obscureText: _obscureCurr,
                      decoration: InputDecoration(
                        labelText: 'Current Password',
                        suffixIcon: IconButton(
                          icon: Icon(_obscureCurr ? Icons.visibility : Icons.visibility_off, size: 20),
                          onPressed: () => setState(() => _obscureCurr = !_obscureCurr),
                        ),
                      ),
                      validator: (v) => (v == null || v.isEmpty) ? 'Current password is required' : null,
                    ),
                    const SizedBox(height: 12),
                    TextFormField(
                      controller: _newPwdController,
                      obscureText: _obscureNew,
                      decoration: InputDecoration(
                        labelText: 'New Password (min 8 chars, 1 upper, 1 number)',
                        suffixIcon: IconButton(
                          icon: Icon(_obscureNew ? Icons.visibility : Icons.visibility_off, size: 20),
                          onPressed: () => setState(() => _obscureNew = !_obscureNew),
                        ),
                      ),
                      validator: (v) {
                        if (v == null || v.length < 8) return 'Password must be at least 8 characters';
                        if (!v.contains(RegExp(r'[A-Z]'))) return 'Must contain at least 1 uppercase letter';
                        if (!v.contains(RegExp(r'[0-9]'))) return 'Must contain at least 1 number';
                        return null;
                      },
                    ),
                    const SizedBox(height: 12),
                    TextFormField(
                      controller: _confirmPwdController,
                      obscureText: _obscureNew,
                      decoration: const InputDecoration(labelText: 'Confirm New Password'),
                      validator: (v) {
                        if (v != _newPwdController.text) return 'Passwords do not match';
                        return null;
                      },
                    ),
                    const SizedBox(height: 16),
                    SizedBox(
                      width: double.infinity,
                      child: ElevatedButton(
                        onPressed: _isChangingPwd ? null : _handleChangePassword,
                        style: ElevatedButton.styleFrom(
                          backgroundColor: ArewaColors.primary600,
                          padding: const EdgeInsets.symmetric(vertical: 12),
                        ),
                        child: _isChangingPwd
                            ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(color: Colors.white, strokeWidth: 2))
                            : const Text('Update Password', style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold)),
                      ),
                    ),
                  ],
                ),
              ),
            ),

            const SizedBox(height: ArewaSpacing.xl),

            // Danger Zone Section
            Text(
              'ACCOUNT MANAGEMENT (DANGER ZONE)',
              style: TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.bold,
                letterSpacing: 0.8,
                color: ArewaColors.error,
              ),
            ),
            const SizedBox(height: 8),

            Container(
              padding: const EdgeInsets.all(ArewaSpacing.md),
              decoration: BoxDecoration(
                color: isDark ? ArewaColors.darkCard : ArewaColors.lightCard,
                borderRadius: BorderRadius.circular(ArewaRadius.md),
                border: Border.all(color: ArewaColors.error.withValues(alpha: 0.4)),
              ),
              child: Column(
                children: [
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.pause_circle_outline, color: ArewaColors.warning),
                    title: const Text('Deactivate Account', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14)),
                    subtitle: const Text(
                      'Temporarily disable your account and hide your profile. You can reactivate anytime.',
                      style: TextStyle(fontSize: 12),
                    ),
                    trailing: OutlinedButton(
                      style: OutlinedButton.styleFrom(
                        side: const BorderSide(color: ArewaColors.warning),
                      ),
                      onPressed: _showDeactivateModal,
                      child: const Text('Deactivate', style: TextStyle(color: ArewaColors.warning, fontSize: 12)),
                    ),
                  ),
                  const Divider(),
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.delete_forever, color: ArewaColors.error),
                    title: const Text('Delete Account Request', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14)),
                    subtitle: const Text(
                      'Permanently delete your profile, data, and sessions with a 30-day grace period.',
                      style: TextStyle(fontSize: 12),
                    ),
                    trailing: ElevatedButton(
                      style: ElevatedButton.styleFrom(backgroundColor: ArewaColors.error),
                      onPressed: _showDeleteAccountModal,
                      child: const Text('Delete', style: TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.bold)),
                    ),
                  ),
                ],
              ),
            ),

            const SizedBox(height: ArewaSpacing.xl),
          ],
        ),
      ),
    );
  }
}
