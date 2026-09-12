import { Body, Controller, Get, Headers, Param, Patch, Post, Query } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard.ts';
import { UserRole } from '../../../../../packages/shared-types/src/enums.ts';
import { RiskEvaluationRequest, RiskReviewUpdate } from '../../../../../packages/shared-types/src/fraud.ts';
import { FraudRiskService } from './fraud.service.ts';

@Controller('fraud')
export class FraudController {
  constructor(private readonly service = new FraudRiskService()) {}

  @Post('evaluate')
  evaluate(@Headers('authorization') authHeader: string | undefined, @Body() body: Omit<RiskEvaluationRequest, 'userId'>) {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) return auth.error!;
    return this.safe(() => this.service.evaluate({ ...body, userId: auth.user!.userId }));
  }

  @Get('evaluations')
  list(@Headers('authorization') authHeader: string | undefined, @Query('transactionId') transactionId?: string) {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) return auth.error!;
    return this.safe(() => this.service.listEvaluations(auth.user!.userId, transactionId));
  }

  @Get('evaluations/:id')
  get(@Headers('authorization') authHeader: string | undefined, @Param('id') evaluationId: string) {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) return auth.error!;
    return this.safe(() => this.service.getEvaluation(auth.user!.userId, evaluationId));
  }

  @Get('events')
  events(@Headers('authorization') authHeader: string | undefined, @Query('transactionId') transactionId?: string) {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) return auth.error!;
    return this.safe(() => this.service.listEvents(auth.user!.userId, transactionId));
  }

  @Patch('evaluations/:id/review')
  review(@Headers('authorization') authHeader: string | undefined, @Param('id') evaluationId: string, @Body() body: RiskReviewUpdate) {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) return auth.error!;
    if (!AuthGuard.authorizeRoles(auth.user.role, [UserRole.ADMIN, UserRole.MODERATOR])) return AuthGuard.forbiddenError('Only authorized risk reviewers may update fraud reviews.');
    return this.safe(() => this.service.updateReview(auth.user!.userId, evaluationId, body, auth.user!.userId));
  }

  private async safe<T>(operation: () => Promise<T>) {
    try { return { success: true, statusCode: 200, data: await operation() }; }
    catch (error: any) { return { success: false, statusCode: 400, error: { code: error?.message || 'RISK_REQUEST_FAILED', message: 'The risk request could not be completed.' } }; }
  }
}
