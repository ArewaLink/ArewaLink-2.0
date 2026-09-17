/// <reference types="vite/client" />

import type {
  DeviceToken,
  Notification,
  NotificationCategory,
  NotificationPreferences,
  NotificationPriority,
  NotificationType,
  RegisterDeviceTokenDTO,
  UpdateNotificationPreferencesDTO,
} from '../../packages/shared-types/src/index.ts';
import { BoundedMemoryCache, cacheKey, DEFAULT_RETRY_POLICY, OfflineOperationQueue, retryDelay } from './performance.ts';
import { createClientCorrelation, safeClientError } from './observability.ts';

const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:4000').replace(/\/$/, '');

type ApiEnvelope<T = any> = { success?: boolean; data?: T; [key: string]: any };

type Listener = (payload: any) => void;

const responseCache = new BoundedMemoryCache();
const offlineQueue = new OfflineOperationQueue();
const CACHEABLE_GETS = new Set(['/api/v1/localization/languages']);

function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 429 || status >= 500;
}

function isNetworkError(error: unknown): boolean {
  return error instanceof TypeError;
}

async function request<T = any>(path: string, authHeader?: string, options: RequestInit = {}): Promise<ApiEnvelope<T>> {
  const method = (options.method || 'GET').toUpperCase();
  const canCache = method === 'GET' && CACHEABLE_GETS.has(path);
  const headers = new Headers(options.headers);
  headers.set('Accept', 'application/json');
  const correlation = createClientCorrelation();
  headers.set('x-request-id', correlation.requestId);
  headers.set('traceparent', `00-${correlation.traceId}-${correlation.requestId.replace(/[^a-z0-9]/gi, '').slice(0, 16).padEnd(16, '0')}-01`);
  if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  const resolvedAuth = authHeader?.startsWith('Bearer ')
    ? authHeader
    : (() => {
        try {
          const tokens = JSON.parse(localStorage.getItem('arewalink_auth_tokens') || 'null');
          return tokens?.accessToken ? `Bearer ${tokens.accessToken}` : undefined;
        } catch {
          return undefined;
        }
      })();
  if (resolvedAuth) headers.set('Authorization', resolvedAuth);
    const key = cacheKey(path, resolvedAuth);
    if (canCache) {
      const cached = responseCache.get<ApiEnvelope<T>>(key);
      if (cached) return cached;
    }
  let response: Response | undefined;
  let lastError: unknown;
  const attempts = method === 'GET' ? DEFAULT_RETRY_POLICY.maxAttempts : 1;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      response = await fetch(`${API_BASE_URL}${path}`, { ...options, headers, signal: options.signal });
      if (!isRetryableStatus(response.status) || attempt === attempts) break;
    } catch (error) {
      lastError = error;
      if (!isNetworkError(error) || attempt === attempts) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, retryDelay(attempt)));
  }
  if (!response) throw lastError instanceof Error ? lastError : new Error('Network request failed');
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = safeClientError(new Error(data?.error?.code || data?.message || `API request failed (${response.status})`));
    throw new Error(`${error.category}:${error.message}`);
  }
  if (data && data.data && typeof data.data === 'object' && !Array.isArray(data.data)) {
    const result = { ...data, ...data.data };
    if (canCache) responseCache.set(key, result, 5 * 60 * 1000);
    return result;
  }
  if (canCache) responseCache.set(key, data, 5 * 60 * 1000);
  return data;
}

const json = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) });

export class BrowserConversationsController {
  listUserConversations(auth?: string) { return request('/api/v1/conversations', auth); }
  getConversationById(auth: string | undefined, conversationId: string) { return request(`/api/v1/conversations/${conversationId}`, auth); }
  createOrGetDirectConversation(auth: string | undefined, body: unknown) { return request('/api/v1/conversations/direct', auth, json(body)); }
  createGroupConversation(auth: string | undefined, body: unknown) { return request('/api/v1/conversations/group', auth, json(body)); }
  getGroupMembers(auth: string | undefined, conversationId: string) { return request(`/api/v1/conversations/${conversationId}/members`, auth); }
  updateGroup(auth: string | undefined, conversationId: string, body: unknown) { return request(`/api/v1/conversations/${conversationId}`, auth, { ...json(body), method: 'PATCH' }); }
  addGroupMembers(auth: string | undefined, conversationId: string, body: unknown) { return request(`/api/v1/conversations/${conversationId}/members`, auth, json(body)); }
  updateMemberRole(auth: string | undefined, conversationId: string, userId: string, body: unknown) { return request(`/api/v1/conversations/${conversationId}/members/${userId}/role`, auth, { ...json(body), method: 'PATCH' }); }
  transferGroupOwnership(auth: string | undefined, conversationId: string, body: unknown) { return request(`/api/v1/conversations/${conversationId}/ownership`, auth, json(body)); }
  removeGroupMember(auth: string | undefined, conversationId: string, userId: string) { return request(`/api/v1/conversations/${conversationId}/members/${userId}`, auth, { method: 'DELETE' }); }
  leaveGroup(auth: string | undefined, conversationId: string, body?: unknown) { return request(`/api/v1/conversations/${conversationId}/leave`, auth, json(body || {})); }
  disbandGroup(auth: string | undefined, conversationId: string) { return request(`/api/v1/conversations/${conversationId}`, auth, { method: 'DELETE' }); }
}

export class BrowserMessagesController {
  getMessages(auth: string | undefined, conversationId: string) { return request(`/api/v1/conversations/${conversationId}/messages`, auth); }
  getSyncChanges(auth: string | undefined, cursor?: string) { return request(`/api/v1/conversations/sync?since=${encodeURIComponent(cursor || '')}`, auth); }
  markAsRead(auth: string | undefined, conversationId: string, body: unknown = {}) { return request(`/api/v1/conversations/${conversationId}/read`, auth, json(body)); }
  sendMessage(auth: string | undefined, conversationId: string, body: unknown) { return request(`/api/v1/conversations/${conversationId}/messages`, auth, json(body)); }
  editMessage(auth: string | undefined, conversationId: string, messageId: string, body: unknown) { return request(`/api/v1/conversations/${conversationId}/messages/${messageId}`, auth, { ...json(body), method: 'PATCH' }); }
  reactToMessage(auth: string | undefined, conversationId: string, messageId: string, body: unknown) { return request(`/api/v1/conversations/${conversationId}/messages/${messageId}/reactions`, auth, json(body)); }
  deleteMessage(auth: string | undefined, conversationId: string, messageId: string, body?: unknown) { return request(`/api/v1/conversations/${conversationId}/messages/${messageId}`, auth, body === undefined ? { method: 'DELETE' } : { ...json(body), method: 'DELETE' }); }
  pinMessage(auth: string | undefined, conversationId: string, messageId: string, pinned: boolean) { return request(`/api/v1/conversations/${conversationId}/messages/${messageId}/pin`, auth, json({ pinned })); }
  saveMessage(auth: string | undefined, conversationId: string, messageId: string) { return request(`/api/v1/conversations/${conversationId}/messages/${messageId}/save`, auth, json({})); }
  unsaveMessage(auth: string | undefined, messageId: string) { return request(`/api/v1/messages/${messageId}/save`, auth, { method: 'DELETE' }); }
  forwardMessage(auth: string | undefined, conversationId: string, messageId: string, body: unknown) { return request(`/api/v1/conversations/${conversationId}/messages/${messageId}/forward`, auth, json(body)); }
  getMessageDetails(auth: string | undefined, conversationId: string, messageId: string) { return request(`/api/v1/conversations/${conversationId}/messages/${messageId}/details`, auth); }
}

export class BrowserContactsController {
  getUserPresence(auth: string | undefined, userId: string) { return request(`/api/v1/users/${userId}/presence`, auth); }
  searchUsers(auth: string | undefined, query: string) { return request(`/api/v1/users/search?q=${encodeURIComponent(query)}`, auth); }
  getContacts(auth?: string) { return request('/api/v1/contacts', auth); }
  getPendingRequests(auth?: string) { return request('/api/v1/contacts/requests', auth); }
  getBlockedUsers(auth?: string) { return request('/api/v1/blocks', auth); }
  getUserProfile(auth: string | undefined, userId: string) { return request(`/api/v1/users/${userId}`, auth); }
  sendRequest(auth: string | undefined, body: unknown) { return request('/api/v1/contacts/request', auth, json(body)); }
  acceptRequest(auth: string | undefined, id: string) { return request(`/api/v1/contacts/${id}/accept`, auth, json({})); }
  declineRequest(auth: string | undefined, id: string) { return request(`/api/v1/contacts/${id}/decline`, auth, json({})); }
  cancelRequest(auth: string | undefined, id: string) { return request(`/api/v1/contacts/${id}/cancel`, auth, json({})); }
  removeContact(auth: string | undefined, userId: string) { return request(`/api/v1/contacts/user/${userId}`, auth, { method: 'DELETE' }); }
  blockUser(auth: string | undefined, body: unknown) { return request('/api/v1/blocks', auth, json(body)); }
  unblockUser(auth: string | undefined, userId: string) { return request(`/api/v1/blocks/${userId}`, auth, { method: 'DELETE' }); }
  reportUser(auth: string | undefined, body: unknown) { return request('/api/v1/reports', auth, json(body)); }
}

export class BrowserMediaController {
  initUpload(auth: string | undefined, body: unknown) { return request('/api/v1/media/upload/init', auth, json(body)); }
  uploadData(auth: string | undefined, attachmentId: string, file: Blob | File, mimeType?: string) { return request(`/api/v1/media/upload/${attachmentId}/data`, auth, { method: 'POST', body: file, headers: mimeType ? { 'Content-Type': mimeType } : undefined }); }
  completeUpload(auth: string | undefined, attachmentId: string, body: unknown) { return request(`/api/v1/media/upload/${attachmentId}/complete`, auth, json(body)); }
  getAttachment(auth: string | undefined, attachmentId: string) { return request(`/api/v1/media/${attachmentId}`, auth); }
  downloadAttachment(auth: string | undefined, attachmentId: string) { return request(`/api/v1/media/${attachmentId}/download`, auth); }
  getConversationMedia(auth: string | undefined, conversationId: string, category?: string) {
    const query = category ? `?category=${encodeURIComponent(category)}` : '';
    return request(`/api/v1/conversations/${conversationId}/media${query}`, auth);
  }
}

export class BrowserCallsService {
  static getInstance() { return new BrowserCallsService(); }
  getCallHistory(auth: string | undefined) { return request('/api/v1/calls/history?limit=50&offset=0', auth); }
  getCallSession(auth: string | undefined, callId: string) { return request(`/api/v1/calls/${callId}`, auth); }
  initiateCall(auth: string | undefined, body: unknown) { return request('/api/v1/calls/initiate', auth, json(body)); }
  respondToCall(auth: string | undefined, callId: string, action: string) { return request(`/api/v1/calls/${callId}/respond`, auth, json({ action })); }
  markConnected(auth: string | undefined, callId: string) { return request(`/api/v1/calls/${callId}/connected`, auth, json({})); }
  updateMediaState(auth: string | undefined, callId: string, body: unknown) { return request(`/api/v1/calls/${callId}/media`, auth, { ...json(body), method: 'PATCH' }); }
  endCall(auth: string | undefined, callId: string, reason: string) { return request(`/api/v1/calls/${callId}/end`, auth, json({ reason })); }
  createVoiceRoom(auth: string | undefined, body: unknown) { return request('/api/v1/voice-rooms', auth, json(body)); }
  getVoiceRoom(auth: string | undefined, roomId: string) { return request(`/api/v1/voice-rooms/${roomId}`, auth); }
  joinVoiceRoom(auth: string | undefined, roomId: string, body: unknown) { return request(`/api/v1/voice-rooms/${roomId}/join`, auth, json(body)); }
  leaveVoiceRoom(auth: string | undefined, roomId: string, deviceId: string) { return request(`/api/v1/voice-rooms/${roomId}/leave`, auth, json({ deviceId })); }
  updateVoiceRoomMedia(auth: string | undefined, roomId: string, body: unknown) { return request(`/api/v1/voice-rooms/${roomId}/media`, auth, { ...json(body), method: 'PATCH' }); }
  endVoiceRoom(auth: string | undefined, roomId: string) { return request(`/api/v1/voice-rooms/${roomId}`, auth, { method: 'DELETE' }); }
}

export class BrowserLocationService {
  start(auth: string | undefined, body: unknown) { return request('/api/v1/location/start', auth, json(body)); }
  end(auth: string | undefined, locationId: string) { return request(`/api/v1/location/${locationId}/end`, auth, json({})); }
}

class BrowserRealtimeService {
  private listeners = new Map<string, Set<Listener>>();
  static getInstance() { return new BrowserRealtimeService(); }
  on(event: string, listener: Listener) { if (!this.listeners.has(event)) this.listeners.set(event, new Set()); this.listeners.get(event)!.add(listener); }
  off(event: string, listener: Listener) { this.listeners.get(event)?.delete(listener); }
  handleConnection(..._args: unknown[]) {}
  handleDisconnect(..._args: unknown[]) {}
  subscribeToConversationRoom(..._args: unknown[]) {}
  unsubscribeFromConversationRoom(..._args: unknown[]) {}
  sendTypingIndicator(..._args: unknown[]) {}
  subscribeToChannelRoom(..._args: unknown[]) {}
  unsubscribeFromChannelRoom(..._args: unknown[]) {}
}

export { BrowserRealtimeService };

export class BrowserNotificationsService {
  static getInstance() { return new BrowserNotificationsService(); }
  async getNotifications(auth: string | undefined, options: { category?: NotificationCategory } = {}) { return request(`/api/v1/notifications${options.category ? `?category=${encodeURIComponent(options.category)}` : ''}`, auth); }
  async getUnreadCount(auth: string | undefined) { return request<{ unreadCount: number }>('/api/v1/notifications/unread-count', auth); }
  async getPreferences(auth: string | undefined) { return request<NotificationPreferences>('/api/v1/notification-preferences', auth); }
  async updatePreferences(auth: string | undefined, updates: UpdateNotificationPreferencesDTO) { return request<NotificationPreferences>('/api/v1/notification-preferences', auth, { ...json(updates), method: 'PATCH' }); }
  async getCategories(auth: string | undefined) { return request('/api/v1/notifications/categories', auth); }
  async getDeviceTokens(auth: string | undefined) { return request<DeviceToken[]>('/api/v1/devices', auth); }
  async registerDeviceToken(auth: string | undefined, body: RegisterDeviceTokenDTO) { return request<DeviceToken>('/api/v1/devices/register', auth, json(body)); }
  async unregisterDeviceToken(auth: string | undefined, tokenId: string) { return request<{ success: boolean }>(`/api/v1/devices/${tokenId}`, auth, { method: 'DELETE' }); }
  async evaluateEligibility(auth: string | undefined, body: { category?: NotificationCategory; type?: NotificationType; priority?: NotificationPriority; channel?: string }) { return request('/api/v1/notifications/eligibility', auth, json(body)); }
  async dispatchNotification(auth: string | undefined, body: { type: NotificationType; category: NotificationCategory; priority?: NotificationPriority; title: string; body: string; actorId?: string; actorName?: string; actorHandle?: string; conversationId?: string; deepLink?: string }) { return request<{ notification: Notification; pushPayload: Record<string, string | number | Record<string, string> | undefined> }>('/api/v1/notifications/dispatch', auth, json(body)); }
  async markAsRead(auth: string | undefined, id: string) { return request(`/api/v1/notifications/${id}/read`, auth, { method: 'PATCH' }); }
  async markAllAsRead(auth: string | undefined, category?: NotificationCategory) { return request('/api/v1/notifications/read-all', auth, json(category ? { category } : {})); }
  async deleteNotification(auth: string | undefined, id: string) { return request(`/api/v1/notifications/${id}`, auth, { method: 'DELETE' }); }
}

export class BrowserCommunicationsService {
  requestOtp(auth: string | undefined, body: { purpose: string; channel: 'email' | 'sms'; destination: string; idempotencyKey?: string }) {
    return request('/api/v1/communications/otp/request', auth, json(body));
  }
  verifyOtp(auth: string | undefined, body: { challengeId: string; code: string }) {
    return request('/api/v1/communications/otp/verify', auth, json(body));
  }
  history(auth: string | undefined) { return request('/api/v1/communications/history', auth); }
  providerStatus(auth: string | undefined, channel: 'email' | 'sms') { return request(`/api/v1/communications/providers/${channel}`, auth); }
}

export class BrowserPaymentsService {
  initialize(auth: string | undefined, body: { amountMinor: string | number; currency?: string; purpose: string; provider: string; idempotencyKey: string; walletId?: string; metadata?: Record<string, unknown> }) { return request('/api/v1/payments/intents', auth, json(body)); }
  get(auth: string | undefined, transactionId: string) { return request(`/api/v1/payments/${transactionId}`, auth); }
  verify(auth: string | undefined, transactionId: string) { return request(`/api/v1/payments/${transactionId}/verify`, auth, json({})); }
  refund(auth: string | undefined, transactionId: string, body: { amountMinor: string | number; idempotencyKey: string; reason?: string }) { return request(`/api/v1/payments/${transactionId}/refunds`, auth, json(body)); }
  reconcile(auth: string | undefined, transactionId: string, body: { observedAmountMinor: string | number; providerReference?: string }) { return request(`/api/v1/payments/${transactionId}/reconcile`, auth, json(body)); }
  audit(auth: string | undefined, transactionId: string) { return request(`/api/v1/payments/${transactionId}/audit`, auth); }
}

export class BrowserLocalizationService {
  private readonly localStorageKey = 'arewalink_language';
  listLanguages() { return request('/api/v1/localization/languages'); }
  getLanguage(auth?: string) { return request('/api/v1/preferences/language', auth); }
  async updateLanguage(auth: string | undefined, language: 'en' | 'ha') {
    const result = await request('/api/v1/preferences/language', auth, { ...json({ language }), method: 'PATCH' });
    try { localStorage.setItem(this.localStorageKey, language); } catch { /* local preference is best effort */ }
    return result;
  }
  getLocalLanguage(): 'en' | 'ha' {
    try { return localStorage.getItem(this.localStorageKey) === 'ha' ? 'ha' : 'en'; } catch { return 'en'; }
  }
  setLocalLanguage(language: 'en' | 'ha') { try { localStorage.setItem(this.localStorageKey, language); } catch { /* best effort */ } }
}

export class BrowserPerformanceService {
  static getInstance() { return new BrowserPerformanceService(); }
  queueSafeOfflineOperation(path: string, method: string, body?: unknown) {
    return offlineQueue.enqueue({ path, method, body: body === undefined ? undefined : JSON.stringify(body) });
  }
  pendingOfflineOperations() { return offlineQueue.list(); }
  removeOfflineOperation(id: string) { offlineQueue.remove(id); }
  clearOfflineOperations() { offlineQueue.clear(); }
  clearSafeGetCache() { responseCache.invalidate(); }
}

export class BrowserChannelsController {
  list(auth: string | undefined, query: { limit?: number; offset?: number }) { return request(`/api/v1/channels?limit=${query.limit || 20}&offset=${query.offset || 0}`, auth); }
  subscribe(auth: string | undefined, channelId: string) { return request(`/api/v1/channels/${channelId}/subscribe`, auth, json({})); }
  publications(auth: string | undefined, channelId: string, query: { limit?: number }) { return request(`/api/v1/channels/${channelId}/publications?limit=${query.limit || 20}`, auth); }
  publish(auth: string | undefined, channelId: string, body: unknown) { return request(`/api/v1/channels/${channelId}/publications`, auth, json(body)); }
}

export class BrowserCommunitiesController {
  discover(auth: string | undefined, query: { limit?: number; offset?: number }) { return request(`/api/v1/communities?limit=${query.limit || 20}&offset=${query.offset || 0}`, auth); }
}

export class BrowserSearchController {
  search(auth: string | undefined, query: string, scope = 'all', limit = 20, offset = 0) { return request(`/api/v1/search?q=${encodeURIComponent(query)}&scope=${scope}&limit=${limit}&offset=${offset}`, auth); }
  recommendations(auth: string | undefined, type = 'people', query = '', limit = 20, offset = 0) {
    const q = query ? `&q=${encodeURIComponent(query)}` : '';
    return request(`/api/v1/search/recommendations?type=${encodeURIComponent(type)}&limit=${limit}&offset=${offset}${q}`, auth);
  }
}

export class BrowserConversationsModule {
  static getController() { return new BrowserConversationsController(); }
  static getService() { return new BrowserConversationsController(); }
}

export class BrowserMessagesModule {
  static getController() { return new BrowserMessagesController(); }
}

export class BrowserContactsModule {
  static getController() { return new BrowserContactsController(); }
}

export class BrowserMediaModule {
  static getController() { return new BrowserMediaController(); }
}

export class BrowserLocationModule {
  static getService() { return new BrowserLocationService(); }
}
