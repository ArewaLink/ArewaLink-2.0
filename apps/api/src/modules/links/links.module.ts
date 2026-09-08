import { LinksService } from './links.service.ts';

export class LinksModule {
  public static readonly moduleName = 'LinksModule';
  private static service?: LinksService;
  static getService() { return this.service || (this.service = new LinksService()); }
}
