import { testDesignSystemTokens } from './design-system.test.ts';
import { closeDatabasePool } from '../../apps/api/src/modules/database/database.provider.ts';
import { testConfigValidation } from './config-schema.test.ts';
import { testSharedTypesAndHealth } from './shared-types.test.ts';
import { testSemanticColorTokens } from '../design-system/semantic-tokens.test.ts';
import { testComponentTokensAndScales } from '../design-system/components.test.ts';
import { testThemeModeContrast } from '../design-system/theme-modes.test.ts';
import { testCryptoService } from '../auth/crypto.test.ts';
import { testAuthValidator } from '../auth/validator.test.ts';
import { testAuthService } from '../auth/auth-service.test.ts';
import { testAuthGuard } from '../auth/auth-guard.test.ts';
import { testUserDiscovery } from '../contacts/discovery.test.ts';
import { testUsernameDiscovery } from '../contacts/username-discovery.test.ts';
import { testRelationshipStateMachine } from '../contacts/relationship-state-machine.test.ts';
import { testBlockingFoundation } from '../contacts/blocking.test.ts';
import { testReportingFoundation } from '../contacts/reporting.test.ts';
import { testContactsSecurity } from '../contacts/security.test.ts';
import { testProfileRetrievalAndUpdate } from '../profile/profile.test.ts';
import { testPrivacySettingsFoundation } from '../profile/privacy.test.ts';
import { testAccountPreferencesAndSettings } from '../profile/settings.test.ts';
import { testSessionManagementFoundation } from '../profile/session-management.test.ts';
import { testAccountLifecycleAndSecurity } from '../profile/account-lifecycle.test.ts';
import { testConversationsFoundation } from '../conversations/conversations.test.ts';
import { testMessagesFoundation } from '../conversations/messages.test.ts';
import { testRealtimeFoundation } from '../conversations/realtime.test.ts';
import { testMediaPipelineFoundation } from '../media/media.test.ts';
import { testGroupConversationsFoundation } from '../conversations/groups.test.ts';
import { testAdvancedMessageInteractions } from '../conversations/advanced-interactions.test.ts';
import { testNotificationsFoundation } from '../notifications/notifications.test.ts';
import { testVoiceAndVideoCallingFoundation } from '../calls/calls.test.ts';
import { testStatusFoundation } from '../status/status.test.ts';
import { testGlobalSearchFoundation } from '../search/search.test.ts';
import { testPresenceHardening } from '../presence/presence.test.ts';
import { testBroadcastChannelsFoundation } from '../channels/channels.test.ts';
import { testCommunitiesFoundation } from '../communities/communities.test.ts';
import { testEncryptionKeyLifecycle } from '../auth/encryption-key-lifecycle.test.ts';
import { testDeviceTrustSessionSecurityAndRecovery } from '../auth/security-device-recovery.test.ts';
import { testAbusePrevention } from '../auth/abuse-prevention.test.ts';
import { testContentModerationFoundation } from '../moderation/moderation.test.ts';
import { testAdminControlCenter } from '../admin/admin-control.test.ts';
import { testProfileIdentityFoundation } from '../profiles/profile-identity.test.ts';
import { testNetworkingFoundation, testStep38NetworkingRecommendations } from '../networking/networking.test.ts';

async function runAllTests() {
  try {
  console.log('================================================================');
  console.log('AREWALINK 2.0 — VERIFICATION TEST SUITE RUNNER');
  console.log('================================================================\n');

  const tests = [
    testDesignSystemTokens(),
    testConfigValidation(),
    testSharedTypesAndHealth(),
    testSemanticColorTokens(),
    testComponentTokensAndScales(),
    testThemeModeContrast(),
    testCryptoService(),
    testAuthValidator(),
    testAuthGuard(),
    await testAuthService(),
    await testProfileRetrievalAndUpdate(),
    await testPrivacySettingsFoundation(),
    await testAccountPreferencesAndSettings(),
    await testSessionManagementFoundation(),
    await testAccountLifecycleAndSecurity(),
    await testUserDiscovery(),
    await testUsernameDiscovery(),
    await testRelationshipStateMachine(),
    await testBlockingFoundation(),
    await testReportingFoundation(),
    await testContactsSecurity(),
    await testConversationsFoundation(),
    await testMessagesFoundation(),
    await testRealtimeFoundation(),
    await testMediaPipelineFoundation(),
    await testGroupConversationsFoundation(),
    await testAdvancedMessageInteractions(),
    await testNotificationsFoundation(),
    await testVoiceAndVideoCallingFoundation(),
    await testStatusFoundation(),
    await testGlobalSearchFoundation(),
    await testPresenceHardening(),
    await testBroadcastChannelsFoundation(),
    await testCommunitiesFoundation(),
    await testEncryptionKeyLifecycle(),
    await testDeviceTrustSessionSecurityAndRecovery(),
    await testAbusePrevention(),
    await testContentModerationFoundation(),
    await testAdminControlCenter(),
    await testProfileIdentityFoundation(),
    await testNetworkingFoundation(),
    await testStep38NetworkingRecommendations(),
  ];

  let passedCount = 0;
  let failedCount = 0;

  for (const t of tests) {
    if (t.passed) {
      console.log(`✅ [PASS] ${t.name}`);
      passedCount++;
    } else {
      console.error(`❌ [FAIL] ${t.name}: ${t.error}`);
      failedCount++;
    }
  }

  console.log('\n----------------------------------------------------------------');
  console.log(`TOTAL: ${tests.length} test suites executed, ${passedCount} PASSED (${failedCount} failed).`);

  if (failedCount > 0) {
    console.error('STATUS: VERIFICATION SUITE FAILED.');
    process.exitCode = 1;
  } else {
    console.log('STATUS: ALL STEP 01 THROUGH STEP 12 TESTS VERIFIED SUCCESSFULLY.');
  }
  } finally {
    await closeDatabasePool();
  }
}

await runAllTests();
