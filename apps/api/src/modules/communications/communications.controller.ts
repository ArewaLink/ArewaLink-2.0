import { Body, Controller, Get, Headers, Param, Post, Req } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard.ts';
import { RequestOtpDTO, VerifyOtpDTO } from '../../../../../packages/shared-types/src/communications.ts';
import { CommunicationsService } from './communications.service.ts';

@Controller('communications')
export class CommunicationsController {
  constructor(private readonly service = new CommunicationsService()) {}

  @Post('otp/request')
  async requestOtp(@Headers('authorization') authHeader: string | undefined, @Body() body: RequestOtpDTO, @Req() request: any) {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) return auth.error!;

    try {
      return this.success(await this.service.requestOtp(auth.user.userId, body, request.ip));
    } catch (error: any) {
      return this.errorFor(error?.message);
    }
  }

  @Post('otp/verify')
  async verifyOtp(@Headers('authorization') authHeader: string | undefined, @Body() body: VerifyOtpDTO, @Req() request: any) {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) return auth.error!;

    try {
      return this.success(await this.service.verifyOtp(auth.user.userId, body, request.ip));
    } catch {
      return this.errorFor('OTP_VERIFICATION_FAILED');
    }
  }

  @Get('history')
  async history(@Headers('authorization') authHeader: string | undefined) {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) return auth.error!;
    return this.success(await this.service.listCommunications(auth.user.userId));
  }

  @Get('providers/:channel')
  async provider(@Headers('authorization') authHeader: string | undefined, @Param('channel') channel: 'email' | 'sms') {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) return auth.error!;
    if (channel !== 'email' && channel !== 'sms') return this.errorFor('UNSUPPORTED_CHANNEL');
    return this.success(this.service.validateProvider(channel));
  }

  private success<T>(data: T, statusCode = 200) {
    return { success: true, statusCode, data, meta: this.meta() };
  }

  private errorFor(code = 'COMMUNICATION_FAILED') {
    const statusCode = code.includes('RATE_LIMIT') ? 429 : code.includes('NOT_FOUND') ? 404 : code.includes('MISMATCH') ? 403 : 400;
    return { success: false, statusCode, error: { code, message: this.safeMessage(code) }, meta: this.meta() };
  }

  private safeMessage(code: string): string {
    if (code === 'OTP_REQUEST_RATE_LIMITED') return 'Too many verification requests. Please retry later.';
    if (code === 'DESTINATION_ACCOUNT_MISMATCH') return 'The verification destination is not associated with this account.';
    if (code === 'INVALID_EMAIL_DESTINATION' || code === 'INVALID_SMS_DESTINATION') return 'The verification destination is invalid.';
    return 'The communication request could not be completed.';
  }

  private meta() {
    return { timestamp: new Date().toISOString(), requestId: `req_${Date.now().toString(36)}` };
  }
}
