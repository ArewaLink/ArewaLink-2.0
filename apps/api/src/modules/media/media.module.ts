import { MediaController } from './media.controller.ts';
import { MediaService } from './media.service.ts';

export class MediaModule {
  private static controller: MediaController;
  private static service: MediaService;

  public static getService(): MediaService {
    if (!MediaModule.service) {
      MediaModule.service = new MediaService();
    }
    return MediaModule.service;
  }

  public static getController(): MediaController {
    if (!MediaModule.controller) {
      MediaModule.controller = new MediaController(MediaModule.getService());
    }
    return MediaModule.controller;
  }
}
