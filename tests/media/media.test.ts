import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { AuthService } from '../../apps/api/src/modules/auth/auth.service.ts';
import { MediaModule } from '../../apps/api/src/modules/media/media.module.ts';
import { StorageService } from '../../apps/api/src/modules/storage/storage.service.ts';
import { MessagesModule } from '../../apps/api/src/modules/messages/messages.module.ts';
import { ConversationsModule } from '../../apps/api/src/modules/conversations/conversations.module.ts';
import {
  MediaCategory,
  AttachmentStatus,
  MessageType,
  ConversationType,
} from '../../packages/shared-types/src/index.ts';

import { authEndpointLimiter } from '../../apps/api/src/modules/auth/rate-limiter.ts';

export async function testMediaPipelineFoundation(): Promise<{ name: string; passed: boolean; error?: string }> {
  try {
    const store = AuthStore.getInstance();
    store.resetForTesting();
    authEndpointLimiter.clearAll();

    const authService = new AuthService();
    const mediaController = MediaModule.getController();
    const messagesController = MessagesModule.getController();
    const conversationsController = ConversationsModule.getController();
    const storageService = StorageService.getInstance();

    // 1. Path Traversal & Filename Sanitization Checks
    const dangerousFileName = '../../../etc/passwd.jpg';
    const sanitized = storageService.sanitizeFileName(dangerousFileName);
    if (sanitized.includes('..') || sanitized.includes('/')) {
      return { name: 'Media Pipeline Foundation', passed: false, error: 'Path traversal characters were not properly stripped' };
    }

    // 2. Dangerous Executable Extension Blocking
    const badExtValidation = storageService.validateUploadMetadata('script.sh.exe', 'application/x-msdownload', 1024, MediaCategory.DOCUMENT);
    if (badExtValidation.isValid) {
      return { name: 'Media Pipeline Foundation', passed: false, error: 'Executable extension .exe was not rejected' };
    }

    // 3. Category Size Limit Enforcement
    const oversizedImage = storageService.validateUploadMetadata('large.jpg', 'image/jpeg', 60 * 1024 * 1024, MediaCategory.IMAGE);
    if (oversizedImage.isValid) {
      return { name: 'Media Pipeline Foundation', passed: false, error: 'Oversized image (>50MB) was not rejected' };
    }

    // 4. Magic Bytes Inspection
    // Valid PNG signature: 89 50 4E 47 0D 0A 1A 0A
    const validPngBuffer = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00]);
    if (!storageService.verifyMagicBytes(validPngBuffer, 'image/png')) {
      return { name: 'Media Pipeline Foundation', passed: false, error: 'Valid PNG magic bytes rejected' };
    }

    // Spoofed file: text claiming to be JPEG
    const fakeJpegBuffer = Buffer.from('THIS IS NOT A JPEG');
    if (storageService.verifyMagicBytes(fakeJpegBuffer, 'image/jpeg')) {
      return { name: 'Media Pipeline Foundation', passed: false, error: 'Fake JPEG with invalid magic bytes was accepted' };
    }

    // 5. Auth Setup: Log in seeded users for conversation & IDOR verification
    // User A: Amina Yusuf (+2348012345678, ArewaPass2026!)
    const userARes = await authService.login({
      identifier: '+2348012345678',
      password: 'ArewaPass2026!',
      platform: 'web' as any,
    });
    if (!userARes.success || !userARes.data) {
      const errDetail = !userARes.success && 'error' in userARes ? JSON.stringify(userARes.error) : 'unknown';
      return { name: 'Media Pipeline Foundation', passed: false, error: `Failed to authenticate User A (Amina): ${errDetail}` };
    }
    const tokenA = `Bearer ${userARes.data.tokens.accessToken}`;
    const userAId = userARes.data.user.userId;

    // User B: Abubakar Sadiq (+2348023456789, AdminSecure2026#)
    const userBRes = await authService.login({
      identifier: '+2348023456789',
      password: 'AdminSecure2026#',
      platform: 'web' as any,
    });
    if (!userBRes.success || !userBRes.data) {
      return { name: 'Media Pipeline Foundation', passed: false, error: 'Failed to authenticate User B (Abubakar)' };
    }
    const tokenB = `Bearer ${userBRes.data.tokens.accessToken}`;
    const userBId = userBRes.data.user.userId;

    // 6. Create direct conversation between User A and User B
    const convRes = await conversationsController.createOrGetDirectConversation(tokenA, {
      targetUserId: userBId,
    });
    if (!convRes.success || !convRes.data) {
      const errDetail = !convRes.success && 'error' in convRes ? JSON.stringify(convRes.error) : 'unknown';
      return { name: 'Media Pipeline Foundation', passed: false, error: `Failed to create conversation between users: ${errDetail}` };
    }
    const conversationId = convRes.data.id;

    // 7. Initialize Media Upload
    const initRes = await mediaController.initUpload(tokenA, {
      originalFileName: 'sunset_photo.png',
      mimeType: 'image/png',
      fileSizeBytes: validPngBuffer.length,
      mediaCategory: MediaCategory.IMAGE,
      conversationId,
    });

    if (!initRes.success || !initRes.data) {
      return { name: 'Media Pipeline Foundation', passed: false, error: 'Failed to initialize media upload' };
    }

    const attachmentId = initRes.data.attachmentId;
    if (!attachmentId || !initRes.data.storageKey.startsWith(`users/${userAId}/conversations/${conversationId}/`)) {
      return { name: 'Media Pipeline Foundation', passed: false, error: `Invalid attachment ID or storage key: ${initRes.data.storageKey}` };
    }

    // 8. Anti-IDOR Security: User B cannot upload data for User A's uncompleted attachment
    const idorUploadRes = await mediaController.uploadData(tokenB, attachmentId, validPngBuffer, 'image/png');
    if (idorUploadRes.success || idorUploadRes.statusCode !== 403) {
      return { name: 'Media Pipeline Foundation', passed: false, error: 'IDOR vulnerability: User B was able to upload data for User A attachment' };
    }

    // 9. Legitimate Upload by Owner (User A)
    const legitUploadRes = await mediaController.uploadData(tokenA, attachmentId, validPngBuffer, 'image/png');
    if (!legitUploadRes.success || !legitUploadRes.data) {
      const errDetail = !legitUploadRes.success && 'error' in legitUploadRes ? JSON.stringify(legitUploadRes.error) : 'unknown';
      return { name: 'Media Pipeline Foundation', passed: false, error: `Owner upload failed: ${errDetail}` };
    }
    if (legitUploadRes.data.uploadStatus !== AttachmentStatus.READY) {
      return { name: 'Media Pipeline Foundation', passed: false, error: 'Attachment status not transitioned to READY' };
    }
    if (!legitUploadRes.data.checksumSha256) {
      return { name: 'Media Pipeline Foundation', passed: false, error: 'SHA256 checksum not computed' };
    }

    // 10. Complete Upload with Dimensions
    const completeRes = await mediaController.completeUpload(tokenA, attachmentId, {
      attachmentId,
      width: 1920,
      height: 1080,
    });
    if (!completeRes.success || !completeRes.data || completeRes.data.width !== 1920) {
      return { name: 'Media Pipeline Foundation', passed: false, error: 'Failed to record attachment dimensions' };
    }

    // 11. Send Message Linking Attachment
    const sendRes = await messagesController.sendMessage(tokenA, conversationId, {
      content: 'Beautiful sunset in Kano!',
      attachmentIds: [attachmentId],
    });

    if (!sendRes.success || !sendRes.data) {
      return { name: 'Media Pipeline Foundation', passed: false, error: 'Failed to send message with attachment' };
    }

    const createdMsg = sendRes.data;
    if (createdMsg.type !== MessageType.IMAGE) {
      return { name: 'Media Pipeline Foundation', passed: false, error: `Expected message type IMAGE, got ${createdMsg.type}` };
    }
    if (!createdMsg.attachments || createdMsg.attachments.length !== 1) {
      return { name: 'Media Pipeline Foundation', passed: false, error: 'Message attachments array missing or invalid' };
    }
    if (createdMsg.attachments[0].id !== attachmentId) {
      return { name: 'Media Pipeline Foundation', passed: false, error: 'Linked attachment ID mismatch' };
    }

    // 12. Recipient (User B) Authorized Download Check
    const userBDownload = await mediaController.downloadAttachment(tokenB, attachmentId);
    if (!userBDownload.success || !userBDownload.data) {
      return { name: 'Media Pipeline Foundation', passed: false, error: 'Recipient in conversation was unable to download attachment' };
    }

    // 13. Third-party Unauthorized Download Check (Anti-IDOR)
    // Fatima Bello (+2348034567890, ModSafe2026!) is NOT in this conversation
    const thirdUserRes = await authService.login({
      identifier: '+2348034567890',
      password: 'ModSafe2026!',
      platform: 'web' as any,
    });
    if (thirdUserRes.success && thirdUserRes.data) {
      const tokenC = `Bearer ${thirdUserRes.data.tokens.accessToken}`;
      const unauthorizedDownload = await mediaController.downloadAttachment(tokenC, attachmentId);
      if (unauthorizedDownload.success) {
        return { name: 'Media Pipeline Foundation', passed: false, error: 'IDOR vulnerability: Non-member user was able to download attachment' };
      }
    }

    // 14. Conversation Media Gallery Query
    const galleryRes = await mediaController.getConversationMedia(tokenB, conversationId, MediaCategory.IMAGE);
    if (!galleryRes.success || !galleryRes.data || galleryRes.data.length !== 1) {
      return { name: 'Media Pipeline Foundation', passed: false, error: 'Gallery query failed to retrieve image attachment' };
    }

    return { name: 'Media Pipeline Foundation', passed: true };
  } catch (err: any) {
    return { name: 'Media Pipeline Foundation', passed: false, error: err?.message || String(err) };
  }
}
