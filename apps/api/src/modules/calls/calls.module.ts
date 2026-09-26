import { CallsService } from './calls.service.ts';
import { CallsController } from './calls.controller.ts';
import { PostgresVoiceRoomRepository } from './voice-room.repository.ts';
import { PostgresCallRepository } from './postgres-call.repository.ts';

/**
 * Calls Module for ArewaLink 2.0 (Step 12: Voice & Video Calling Foundation)
 */
export class CallsModule {
  public static readonly moduleName = 'CallsModule';

  private static serviceInstance: CallsService;
  private static controllerInstance: CallsController;
  private static callRepositoryInstance: PostgresCallRepository;
  private static voiceRoomRepositoryInstance: PostgresVoiceRoomRepository;

  public static getService(): CallsService {
    if (!this.serviceInstance) {
      this.serviceInstance = new CallsService(undefined, undefined, undefined, this.getCallRepository(), this.getVoiceRoomRepository());
    }
    return this.serviceInstance;
  }

  public static getController(): CallsController {
    if (!this.controllerInstance) {
      this.controllerInstance = new CallsController(this.getService());
    }
    return this.controllerInstance;
  }

  public static getVoiceRoomRepository(): PostgresVoiceRoomRepository {
    if (!this.voiceRoomRepositoryInstance) this.voiceRoomRepositoryInstance = new PostgresVoiceRoomRepository();
    return this.voiceRoomRepositoryInstance;
  }

  public static getCallRepository(): PostgresCallRepository {
    if (!this.callRepositoryInstance) this.callRepositoryInstance = new PostgresCallRepository();
    return this.callRepositoryInstance;
  }
}
