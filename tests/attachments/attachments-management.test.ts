import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { AttachmentsService } from '../../apps/api/src/modules/attachments/attachments.service.ts';
import { StorageService } from '../../apps/api/src/modules/storage/storage.service.ts';
import { MediaCategory, AttachmentStatus } from '../../packages/shared-types/src/index.ts';

export async function testAttachmentManagement(): Promise<{ name: string; passed: boolean; error?: string }> {
  const name = 'Step 22: Attachment management security and lifecycle';
  try {
    const store = AuthStore.getInstance();
    store.resetForTesting();
    const attachments = new AttachmentsService();
    const storage = StorageService.getInstance();
    const ownerId = 'a1111111-1111-4111-8111-111111111111';
    const memberId = 'a2222222-2222-4222-8222-222222222222';
    const outsiderId = 'a6666666-6666-4666-8666-666666666666';
    const group = store.createGroupConversation(ownerId, { title: 'Attachment Test Group', memberUserIds: [memberId] });
    if (!group.conversation) throw new Error('Conversation fixture failed');
    const invalid = storage.validateUploadMetadata('../payload.exe', 'application/x-msdownload', 10, MediaCategory.FILE);
    if (invalid.isValid) throw new Error('Dangerous MIME was accepted');
    const valid = storage.validateUploadMetadata('report.txt', 'text/plain', 10, MediaCategory.FILE);
    if (!valid.isValid) throw new Error('Allowlisted generic file was rejected');
    const init = attachments.init(ownerId, { conversationId: group.conversation.id, originalFileName: '../report.txt', mimeType: 'text/plain', fileSizeBytes: 10, mediaCategory: MediaCategory.FILE });
    if (!init.success || !init.attachment) throw new Error('Authorized attachment initialization failed');
    if (attachments.get(init.attachment.id, outsiderId).success) throw new Error('Unauthorized metadata access succeeded');
    const uploaded = await attachments.upload(init.attachment.id, ownerId, Buffer.from('document!!'), 'text/plain');
    if (!uploaded.success || uploaded.attachment?.uploadStatus !== AttachmentStatus.READY) throw new Error('Valid attachment upload failed');
    const completed = attachments.complete(init.attachment.id, ownerId, { attachmentId: init.attachment.id });
    if (!completed.success) throw new Error('Attachment completion failed');
    if (!attachments.get(init.attachment.id, memberId).success) throw new Error('Authorized member metadata access failed');
    if ((await attachments.delete(init.attachment.id, memberId)).success) throw new Error('Non-owner deletion succeeded');
    if (!(await attachments.delete(init.attachment.id, ownerId)).success) throw new Error('Owner deletion failed');
    if (attachments.get(init.attachment.id, ownerId).success) throw new Error('Deleted attachment remained readable');
    return { name, passed: true };
  } catch (error: any) {
    return { name, passed: false, error: error?.message || String(error) };
  }
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('/attachments-management.test.ts')) testAttachmentManagement().then((result) => { console.log(result); if (!result.passed) process.exitCode = 1; });
