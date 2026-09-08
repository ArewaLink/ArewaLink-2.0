import { LocationController } from './location.controller.ts';
import { LocationService } from './location.service.ts';
import { PostgresLocationRepository } from './location.repository.ts';

export class LocationModule {
  public static readonly moduleName = 'LocationModule';
  private static service?: LocationService;
  private static controller?: LocationController;
  private static repository?: PostgresLocationRepository;
  static getService() { return this.service || (this.service = LocationService.getInstance()); }
  static getController() { return this.controller || (this.controller = new LocationController(this.getService())); }
  static getPostgresRepository() { return this.repository || (this.repository = new PostgresLocationRepository()); }
}
