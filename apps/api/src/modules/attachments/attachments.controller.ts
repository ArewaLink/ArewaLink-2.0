import { AuthGuard } from '../auth/auth.guard.ts';
import { AttachmentsService } from './attachments.service.ts';
import { CompleteUploadDTO, InitUploadDTO } from '../../../../../packages/shared-types/src/index.ts';

export class AttachmentsController {
  constructor(private service = new AttachmentsService()) {}
  init(authHeader: string | undefined, body: InitUploadDTO) { const auth = AuthGuard.authenticate(authHeader); return auth.authenticated && auth.user ? this.service.init(auth.user.userId, body) : auth.error!; }
  upload(authHeader: string | undefined, attachmentId: string, data: Buffer | Uint8Array, mimeType?: string) { const auth = AuthGuard.authenticate(authHeader); return auth.authenticated && auth.user ? this.service.upload(attachmentId, auth.user.userId, data, mimeType) : auth.error!; }
  complete(authHeader: string | undefined, attachmentId: string, body: CompleteUploadDTO) { const auth = AuthGuard.authenticate(authHeader); return auth.authenticated && auth.user ? this.service.complete(attachmentId, auth.user.userId, body) : auth.error!; }
  get(authHeader: string | undefined, attachmentId: string) { const auth = AuthGuard.authenticate(authHeader); return auth.authenticated && auth.user ? this.service.get(attachmentId, auth.user.userId) : auth.error!; }
  delete(authHeader: string | undefined, attachmentId: string) { const auth = AuthGuard.authenticate(authHeader); return auth.authenticated && auth.user ? this.service.delete(attachmentId, auth.user.userId) : auth.error!; }
}
