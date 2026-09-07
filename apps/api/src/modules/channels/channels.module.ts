import { ChannelsController } from './channels.controller.ts';
import { ChannelsService } from './channels.service.ts';
import { InMemoryChannelRepository } from './channels.repository.ts';
import { PostgresChannelRepository } from './postgres-channel.repository.ts';

export class ChannelsModule {
  public static readonly moduleName = 'ChannelsModule';
  private static serviceInstance: ChannelsService;
  private static controllerInstance: ChannelsController;

  public static getService(): ChannelsService {
    if (!this.serviceInstance) {
      const repository = process.env.CHANNEL_REPOSITORY === 'postgres'
        ? new PostgresChannelRepository()
        : new InMemoryChannelRepository();
      this.serviceInstance = new ChannelsService(repository);
    }
    return this.serviceInstance;
  }

  public static getController(): ChannelsController {
    if (!this.controllerInstance) this.controllerInstance = new ChannelsController(this.getService());
    return this.controllerInstance;
  }
}
