import { Body, Controller, Delete, Get, Headers, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { AuthController } from '../modules/auth/auth.controller.ts';
import { CallsController } from '../modules/calls/calls.controller.ts';
import { CommunitiesController } from '../modules/communities/communities.controller.ts';
import { ConversationsController } from '../modules/conversations/conversations.controller.ts';
import { HealthController } from '../modules/health/health.controller.ts';
import { MessagesController } from '../modules/messages/messages.controller.ts';
import { SearchController } from '../modules/search/search.controller.ts';
import { UsersController } from '../modules/users/users.controller.ts';
import { NotificationsController } from '../modules/notifications/notifications.controller.ts';
import { CommunicationsController } from '../modules/communications/communications.controller.ts';
import { PaymentController } from '../modules/payments/payment.controller.ts';
import { FraudController } from '../modules/fraud/fraud.controller.ts';
import { LocalizationController } from '../modules/localization/localization.controller.ts';
import { AnalyticsController } from '../modules/analytics/analytics.controller.ts';
import { checkDatabaseConnection } from '../modules/database/database.provider.ts';
import { RedisHealthService } from './redis-health.service.ts';

@Controller()
export class ApiController {
  private readonly auth = new AuthController();
  private readonly calls = new CallsController();
  private readonly communities = new CommunitiesController();
  private readonly conversations = new ConversationsController();
  private readonly health = new HealthController();
  private readonly messages = new MessagesController();
  private readonly searchController = new SearchController();
  private readonly users = new UsersController();
  private readonly notifications = new NotificationsController();
  private readonly communications = new CommunicationsController();
  private readonly payments = new PaymentController();
  private readonly fraud = new FraudController();
  private readonly localization = new LocalizationController();
  private readonly analytics = new AnalyticsController();
  private readonly redis = new RedisHealthService();

  @Get('health')
  async getHealth() {
    const [database, redis] = await Promise.all([checkDatabaseConnection(), this.redis.check()]);
    const timestamp = new Date().toISOString();
    return {
      success: database.connected && redis.status === 'connected',
      statusCode: database.connected && redis.status === 'connected' ? 200 : 503,
      data: {
        status: database.connected && redis.status === 'connected' ? 'ok' : 'degraded',
        uptime: process.uptime(),
        timestamp,
        services: {
          database: database.connected ? 'connected' : 'disconnected',
          redis: redis.status,
        },
      },
      meta: { timestamp, requestId: 'health_check', database: database.database, redisError: redis.error },
    };
  }

  @Post('auth/register') register(@Body() body: any, @Req() request: any) { return this.auth.register(body, request.ip, request.headers['user-agent']); }
  @Post('auth/login') login(@Body() body: any, @Req() request: any) { return this.auth.login(body, request.ip, request.headers['user-agent']); }
  @Post('auth/refresh') refresh(@Body() body: any, @Req() request: any) { return this.auth.refresh(body, request.ip); }
  @Post('auth/logout') logout(@Headers('authorization') auth: string | undefined, @Body() body: any) { return this.auth.logout(auth, body); }
  @Get('auth/sessions') sessions(@Headers('authorization') auth: string | undefined) { return this.auth.getSessions(auth); }
  @Delete('auth/sessions/:id') revokeSession(@Headers('authorization') auth: string | undefined, @Param('id') id: string) { return this.auth.revokeSession(auth, id); }

  @Get('users/me') getMe(@Headers('authorization') auth: string | undefined) { return this.users.getMe(auth); }
  @Patch('users/me') updateMe(@Headers('authorization') auth: string | undefined, @Body() body: any) { return this.users.updateMe(auth, body); }

  @Get('conversations') listConversations(@Headers('authorization') auth: string | undefined) { return this.conversations.listUserConversations(auth); }
  @Post('conversations/direct') directConversation(@Headers('authorization') auth: string | undefined, @Body() body: any) { return this.conversations.createOrGetDirectConversation(auth, body); }
  @Get('conversations/:id') conversation(@Headers('authorization') auth: string | undefined, @Param('id') id: string) { return this.conversations.getConversationById(auth, id); }
  @Get('conversations/:id/messages') getMessages(@Headers('authorization') auth: string | undefined, @Param('id') id: string, @Query('cursor') cursor?: string, @Query('limit') limit?: string) { return this.messages.getMessages(auth, id, cursor, limit ? Number(limit) : undefined); }
  @Post('conversations/:id/messages') sendMessage(@Headers('authorization') auth: string | undefined, @Param('id') id: string, @Body() body: any) { return this.messages.sendMessage(auth, id, body); }

  @Get('communities') discoverCommunities(@Headers('authorization') auth: string | undefined, @Query() query: any) { return this.communities.discover(auth, query); }
  @Get('search') search(@Headers('authorization') auth: string | undefined, @Query('q') q: string = '', @Query('scope') scope?: string, @Query('limit') limit?: string, @Query('offset') offset?: string) {
    return this.searchController.search(auth, q, scope as any, limit ? Number(limit) : undefined, offset ? Number(offset) : undefined);
  }
  @Get('search/recommendations') searchRecommendations(@Headers('authorization') auth: string | undefined, @Query() query: any) {
    return this.searchController.getRecommendations(auth, query);
  }

  @Get('notifications') listNotifications(@Headers('authorization') auth: string | undefined, @Query() query: any) { return this.notifications.getNotifications(auth, query); }
  @Get('notifications/unread-count') unreadCount(@Headers('authorization') auth: string | undefined) { return this.notifications.getUnreadCount(auth); }
  @Get('notifications/categories') notificationCategories(@Headers('authorization') auth: string | undefined) { return this.notifications.getCategories(auth); }
  @Get('notification-preferences') getUserPreferences(@Headers('authorization') auth: string | undefined) { return this.notifications.getPreferences(auth); }
  @Patch('notification-preferences') updateUserPreferences(@Headers('authorization') auth: string | undefined, @Body() body: any) { return this.notifications.updatePreferences(auth, body); }
  @Patch('notifications/:id/read') markNotificationRead(@Headers('authorization') auth: string | undefined, @Param('id') id: string) { return this.notifications.markAsRead(auth, id); }
  @Post('notifications/read-all') markAllNotificationsRead(@Headers('authorization') auth: string | undefined, @Body() body: any) { return this.notifications.markAllAsRead(auth, body); }
  @Delete('notifications/:id') deleteNotification(@Headers('authorization') auth: string | undefined, @Param('id') id: string) { return this.notifications.deleteNotification(auth, id); }
  @Post('notifications/eligibility') evaluateNotificationEligibility(@Headers('authorization') auth: string | undefined, @Body() body: any) { return this.notifications.evaluateEligibility(auth, body); }

  @Post('communications/otp/request') requestCommunicationOtp(@Headers('authorization') auth: string | undefined, @Body() body: any, @Req() request: any) { return this.communications.requestOtp(auth, body, request); }
  @Post('communications/otp/verify') verifyCommunicationOtp(@Headers('authorization') auth: string | undefined, @Body() body: any, @Req() request: any) { return this.communications.verifyOtp(auth, body, request); }
  @Get('communications/history') communicationHistory(@Headers('authorization') auth: string | undefined) { return this.communications.history(auth); }
  @Get('communications/providers/:channel') communicationProvider(@Headers('authorization') auth: string | undefined, @Param('channel') channel: 'email' | 'sms') { return this.communications.provider(auth, channel); }

  @Post('payments/intents') initializePayment(@Headers('authorization') auth: string | undefined, @Body() body: any) { return this.payments.initializePayment(auth || '', body); }
  @Get('payments/:id') getPayment(@Headers('authorization') auth: string | undefined, @Param('id') id: string) { return this.payments.getTransaction(auth || '', id); }
  @Post('payments/:id/verify') verifyPayment(@Headers('authorization') auth: string | undefined, @Param('id') id: string) { return this.payments.verifyPayment(auth || '', id); }
  @Post('payments/:id/refunds') refundPayment(@Headers('authorization') auth: string | undefined, @Param('id') id: string, @Body() body: any) { return this.payments.requestRefund(auth || '', id, body); }
  @Post('payments/:id/reconcile') reconcilePayment(@Headers('authorization') auth: string | undefined, @Param('id') id: string, @Body() body: any) { return this.payments.reconcile(auth || '', id, body); }
  @Get('payments/:id/audit') paymentAudit(@Headers('authorization') auth: string | undefined, @Param('id') id: string) { return this.payments.audit(auth || '', id); }
  @Post('payments/webhooks/:provider') paymentWebhook(@Param('provider') provider: string, @Headers('x-payment-signature') signature: string | undefined, @Body() body: Record<string, unknown>) { return this.payments.processStep51Webhook(provider, signature, body); }

  @Post('fraud/evaluate') evaluateFraud(@Headers('authorization') auth: string | undefined, @Body() body: any) { return this.fraud.evaluate(auth, body); }
  @Get('fraud/evaluations') fraudEvaluations(@Headers('authorization') auth: string | undefined, @Query('transactionId') transactionId?: string) { return this.fraud.list(auth, transactionId); }
  @Get('fraud/evaluations/:id') fraudEvaluation(@Headers('authorization') auth: string | undefined, @Param('id') id: string) { return this.fraud.get(auth, id); }
  @Get('fraud/events') fraudEvents(@Headers('authorization') auth: string | undefined, @Query('transactionId') transactionId?: string) { return this.fraud.events(auth, transactionId); }
  @Patch('fraud/evaluations/:id/review') reviewFraud(@Headers('authorization') auth: string | undefined, @Param('id') id: string, @Body() body: any) { return this.fraud.review(auth, id, body); }

  @Post('analytics/events')
  ingestAnalyticsEvent(
    @Headers('authorization') auth: string | undefined,
    @Body() body: any,
  ) {
    return this.analytics.ingest(auth || '', body);
  }
  @Get('analytics/events')
  queryAnalyticsEvents(
    @Headers('authorization') auth: string | undefined,
    @Query() query: any,
  ) {
    return this.analytics.queryEvents(auth || '', query);
  }
  @Get('analytics/summary')
  summarizeAnalytics(
    @Headers('authorization') auth: string | undefined,
    @Query() query: any,
  ) {
    return this.analytics.summarize(auth || '', query);
  }
  @Get('localization/languages') localizationLanguages() { return this.localization.listLanguages(); }
  @Get('preferences/language') getLanguagePreference(@Headers('authorization') auth: string | undefined) { return this.localization.getLanguage(auth); }
  @Patch('preferences/language') updateLanguagePreference(@Headers('authorization') auth: string | undefined, @Body() body: { language?: string }) { return this.localization.updateLanguage(auth, body.language); }

  @Get('calls/config') rtcConfig(@Headers('authorization') auth: string | undefined) { return this.calls.getRtcConfig(auth); }
  @Get('calls/history') callHistory(@Headers('authorization') auth: string | undefined, @Query() query: any) { return this.calls.getCallHistory(auth, query); }
  @Get('calls/:id') callSession(@Headers('authorization') auth: string | undefined, @Param('id') id: string) { return this.calls.getCallSession(auth, id); }

  @Post('voice-rooms') createVoiceRoom(@Headers('authorization') auth: string | undefined, @Body() body: any) { return this.calls.createVoiceRoom(auth, body); }
  @Get('voice-rooms/:id') getVoiceRoom(@Headers('authorization') auth: string | undefined, @Param('id') id: string) { return this.calls.getVoiceRoom(auth, id); }
  @Post('voice-rooms/:id/join') joinVoiceRoom(@Headers('authorization') auth: string | undefined, @Param('id') id: string, @Body() body: any) { return this.calls.joinVoiceRoom(auth, id, body); }
  @Post('voice-rooms/:id/leave') leaveVoiceRoom(@Headers('authorization') auth: string | undefined, @Param('id') id: string, @Body() body: { deviceId: string }) { return this.calls.leaveVoiceRoom(auth, id, body.deviceId); }
  @Patch('voice-rooms/:id/media') updateVoiceRoomMedia(@Headers('authorization') auth: string | undefined, @Param('id') id: string, @Body() body: { isMuted?: boolean; isVideoOff?: boolean }) { return this.calls.updateVoiceRoomMedia(auth, { roomId: id, ...body }); }
  @Delete('voice-rooms/:id') endVoiceRoom(@Headers('authorization') auth: string | undefined, @Param('id') id: string) { return this.calls.endVoiceRoom(auth, id); }
}
