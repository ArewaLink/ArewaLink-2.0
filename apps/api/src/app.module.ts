import { HealthModule } from './modules/health/health.module.ts';
import { AuthModule } from './modules/auth/auth.module.ts';
import { UsersModule } from './modules/users/users.module.ts';
import { ContactsModule } from './modules/contacts/contacts.module.ts';
import { ConversationsModule } from './modules/conversations/conversations.module.ts';
import { MessagesModule } from './modules/messages/messages.module.ts';
import { RealtimeModule } from './modules/realtime/realtime.module.ts';
import { NotificationsModule } from './modules/notifications/notifications.module.ts';
import { CallsModule } from './modules/calls/calls.module.ts';
import { SearchModule } from './modules/search/search.module.ts';
import { DatabaseModule } from './modules/database/database.module.ts';
import { ChannelsModule } from './modules/channels/channels.module.ts';
import { CommunitiesModule } from './modules/communities/communities.module.ts';
import { LocationModule } from './modules/location/location.module.ts';
import { AttachmentsModule } from './modules/attachments/attachments.module.ts';
import { LinksModule } from './modules/links/links.module.ts';

export class AppModule {
  public static readonly imports = [
    HealthModule,
    AuthModule,
    UsersModule,
    ContactsModule,
    ConversationsModule,
    MessagesModule,
    RealtimeModule,
    NotificationsModule,
    CallsModule,
    SearchModule,
    DatabaseModule,
    ChannelsModule,
    CommunitiesModule,
    LocationModule,
    AttachmentsModule,
    LinksModule,
  ];
}
