import { AttachmentsController } from './attachments.controller.ts';
import { AttachmentsService } from './attachments.service.ts';
import { PostgresAttachmentsRepository } from './postgres-attachments.repository.ts';

export class AttachmentsModule {
  public static readonly moduleName = 'AttachmentsModule';
  private static service?: AttachmentsService;
  private static controller?: AttachmentsController;
  private static postgresRepository?: PostgresAttachmentsRepository;
  static getService() { return this.service || (this.service = new AttachmentsService()); }
  static getController() { return this.controller || (this.controller = new AttachmentsController(this.getService())); }
  static getPostgresRepository() { return this.postgresRepository || (this.postgresRepository = new PostgresAttachmentsRepository()); }
}
