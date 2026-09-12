import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { AuthService } from '../../apps/api/src/modules/auth/auth.service.ts';
import { MediaModule } from '../../apps/api/src/modules/media/media.module.ts';
import { ConversationsModule } from '../../apps/api/src/modules/conversations/conversations.module.ts';
import { authEndpointLimiter } from '../../apps/api/src/modules/auth/rate-limiter.ts';
import { MediaCategory, AttachmentStatus } from '../../packages/shared-types/src/index.ts';

export async function testStep48MediaProcessingAndCDNDelivery(): Promise<{ name: string; passed: boolean; error?: string }> {
  try {
    const store = AuthStore.getInstance();
    store.resetForTesting();
    authEndpointLimiter.clearAll();

    const authService = new AuthService();
    const mediaController = MediaModule.getController();
    const conversationsController = ConversationsModule.getController();

    const userARes = await authService.login({
      identifier: '+2348012345678',
      password: 'ArewaPass2026!',
      platform: 'web' as any,
    });

    if (!userARes.success || !userARes.data) {
      throw new Error('Failed to authenticate Amina');
    }

    const tokenA = `Bearer ${userARes.data.tokens.accessToken}`;
    const userAId = userARes.data.user.userId;

    const userBRes = await authService.login({
      identifier: '+2348023456789',
      password: 'AdminSecure2026#',
      platform: 'web' as any,
    });

    if (!userBRes.success || !userBRes.data) {
      throw new Error('Failed to authenticate Abubakar');
    }

    const tokenB = `Bearer ${userBRes.data.tokens.accessToken}`;
    const userBId = userBRes.data.user.userId;

    const convRes = await conversationsController.createOrGetDirectConversation(tokenA, {
      targetUserId: userBId,
    });

    if (!convRes.success || !convRes.data) {
      throw new Error('Failed to create direct conversation');
    }

    const conversationId = convRes.data.id;

    const initRes = await mediaController.initUpload(tokenA, {
      originalFileName: 'step48-cover.png',
      mimeType: 'image/png',
      fileSizeBytes: 2048,
      mediaCategory: MediaCategory.IMAGE,
      conversationId,
    });

    if (!initRes.success || !initRes.data) {
      throw new Error('Failed to initialize upload');
    }

    const attachmentId = initRes.data.attachmentId;
    const pngBuffer = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
    const uploadRes = await mediaController.uploadData(tokenA, attachmentId, pngBuffer, 'image/png');

    if (!uploadRes.success || !uploadRes.data) {
      throw new Error('Failed to upload attachment data');
    }

    const completeRes = await mediaController.completeUpload(tokenA, attachmentId, {
      width: 1200,
      height: 800,
      thumbnailUrl: `/api/v1/media/${attachmentId}/download`,
      thumbnailStorageKey: `users/${userAId}/conversations/${conversationId}/${attachmentId}_thumbnail.png`,
      processingStatus: 'processed',
      optimizedFileSizeBytes: 1536,
      compressionRatio: 0.75,
      processingNotes: ['compressed for delivery', 'generated thumbnail'],
      deliveryUrl: `/api/v1/media/${attachmentId}/download`,
    });

    if (!completeRes.success || !completeRes.data) {
      throw new Error('Failed to complete upload');
    }

    const attachment = completeRes.data;

    if (attachment.uploadStatus !== AttachmentStatus.READY) {
      throw new Error(`Expected attachment READY, got ${attachment.uploadStatus}`);
    }

    if (attachment.processingStatus !== 'processed') {
      throw new Error(`Expected processingStatus processed, got ${attachment.processingStatus}`);
    }

    if (!attachment.deliveryDescriptor || !attachment.deliveryDescriptor.variants?.length) {
      throw new Error('Step 48 delivery descriptor was not generated');
    }

    if (!attachment.deliveryDescriptor.downloadUrl) {
      throw new Error('Step 48 delivery descriptor is missing downloadUrl');
    }

    if (!attachment.deliveryDescriptor.streamUrl || !attachment.deliveryDescriptor.streamUrl.includes('/api/v1/media/stream?')) {
      throw new Error('Step 48 delivery descriptor should expose a signed stream URL');
    }

    if (!attachment.deliveryDescriptor.variants.some((variant) => variant.role === 'original')) {
      throw new Error('Step 48 delivery descriptor should include the original media variant');
    }

    if (!attachment.deliveryDescriptor.variants.some((variant) => variant.role === 'thumbnail')) {
      throw new Error('Step 48 delivery descriptor should include the thumbnail variant');
    }

    const metadataRes = await mediaController.getAttachment(tokenB, attachmentId);
    if (!metadataRes.success || !metadataRes.data) {
      throw new Error('Recipient could not retrieve attachment metadata');
    }

    if (!metadataRes.data.deliveryDescriptor || !metadataRes.data.deliveryDescriptor.downloadUrl) {
      throw new Error('Recipient metadata missing delivery descriptor');
    }

    return { name: 'Step 48: Media Processing, Compression & CDN Delivery', passed: true };
  } catch (error: any) {
    return {
      name: 'Step 48: Media Processing, Compression & CDN Delivery',
      passed: false,
      error: error?.message || String(error),
    };
  }
}

const result = await testStep48MediaProcessingAndCDNDelivery();
console.log(result.passed ? `✅ [PASS] ${result.name}` : `❌ [FAIL] ${result.name}: ${result.error}`);
if (!result.passed) {
  process.exit(1);
}
