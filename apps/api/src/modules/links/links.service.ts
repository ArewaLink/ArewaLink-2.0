import { AuthStore } from '../auth/auth.store.ts';
import { RealtimeService } from '../realtime/realtime.service.ts';
import { LinkPreviewService } from './link-preview.service.ts';

export class LinksService {
  constructor(private store = AuthStore.getInstance(), private realtime = RealtimeService.getInstance(), private previews = new LinkPreviewService()) {}

  public async enrichMessage(conversationId: string, messageId: string, senderId: string, content: string): Promise<void> {
    const preview = await this.previews.previewContent(content);
    if (!preview) return;
    const result = this.store.attachLinkPreview(conversationId, messageId, senderId, preview);
    if (result.success && result.message) this.realtime.broadcastMessageUpdated(conversationId, result.message);
  }
}
