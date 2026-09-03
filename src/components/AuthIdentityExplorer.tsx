import React, { useState } from 'react';
import {
  KeyRound,
  ShieldCheck,
  Smartphone,
  Laptop,
  Radio,
  UserCheck,
  UserPlus,
  LogOut,
  RefreshCw,
  Trash2,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Clock,
  Terminal,
  Layers,
  Database,
} from 'lucide-react';
import {
  Button,
  Input,
  Avatar,
  Badge,
  Card,
  ConfirmDialog,
} from '../../packages/design-system/src/index.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { CryptoService } from '../../apps/api/src/modules/auth/crypto.service.ts';
import { DevicePlatform } from '../../packages/shared-types/src/index.ts';

export const AuthIdentityExplorer: React.FC = () => {
  const {
    user,
    session,
    tokens,
    activeSessions,
    isAuthenticated,
    isLoading,
    error,
    login,
    register,
    logout,
    updateProfile,
    revokeSession,
    refreshActiveSessions,
    switchDemoAccount,
  } = useAuth();

  // Test custom credentials state
  const [activeSubTab, setActiveSubTab] = useState<'profile' | 'privacy-settings' | 'sessions' | 'sandbox' | 'jwt-inspector' | 'crypto'>('profile');

  // Sandbox Form States
  const [regName, setRegName] = useState('Dr. Sanusi Lamido');
  const [regPhone, setRegPhone] = useState('+234 809 555 4321');
  const [regHandle, setRegHandle] = useState('sanusi_l');
  const [regPassword, setRegPassword] = useState('ArewaKey2026!');
  const [sandboxActionLog, setSandboxActionLog] = useState<string[]>([
    '[System] Initialized Auth & Identity Engine with PBKDF2-SHA512 and JWT HS256 tokens.',
  ]);

  // Crypto Sandbox State
  const [customPasswordToHash, setCustomPasswordToHash] = useState('ArewaPass2026!');
  const [hashResult, setHashResult] = useState<{ hash: string; salt: string } | null>(() =>
    CryptoService.hashPassword('ArewaPass2026!')
  );
  const [testPasswordToVerify, setTestPasswordToVerify] = useState('ArewaPass2026!');
  const [verifyResult, setVerifyResult] = useState<boolean | null>(null);

  const addLog = (msg: string) => {
    setSandboxActionLog((prev) => [`[${new Date().toLocaleTimeString()}] ${msg}`, ...prev.slice(0, 19)]);
  };

  const handleCreateTestUser = async (e: React.FormEvent) => {
    e.preventDefault();
    addLog(`Initiating registration for ${regName} (${regPhone})...`);
    const res = await register({
      fullName: regName,
      phoneNumber: regPhone,
      handle: regHandle,
      password: regPassword,
      deviceName: 'Sandbox Workstation (Linux)',
      platform: DevicePlatform.DESKTOP,
    });

    if (res.success) {
      addLog(`✅ Registration successful! Created Account UUID: ${res.data?.user.userId}`);
    } else {
      addLog(`❌ Registration rejected: ${res.error}`);
    }
  };

  const handleComputeHash = () => {
    const res = CryptoService.hashPassword(customPasswordToHash);
    setHashResult(res);
    setVerifyResult(null);
    addLog(`Computed PBKDF2-SHA512 hash with 100,000 iterations and 32-byte salt.`);
  };

  const handleTestVerify = () => {
    if (!hashResult) return;
    const isValid = CryptoService.verifyPassword(testPasswordToVerify, hashResult.hash, hashResult.salt);
    setVerifyResult(isValid);
    addLog(`Verified password: ${isValid ? 'MATCH (Valid Credentials)' : 'MISMATCH (Invalid Password)'}`);
  };

  // Decode JWT payload for inspector
  const decodeTokenParts = (tokenString?: string) => {
    if (!tokenString) return null;
    try {
      const parts = tokenString.split('.');
      if (parts.length !== 3) return null;
      const header = JSON.parse(atob(parts[0].replace(/-/g, '+').replace(/_/g, '/')));
      const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
      return { header, payload, signature: parts[2] };
    } catch {
      return null;
    }
  };

  const decodedJwt = decodeTokenParts(tokens?.accessToken);

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-[#161E1A] p-6 rounded-xl border border-[#24322B] flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-[#D4AF37]" />
            Authentication, User Identity & Session Manager
          </h2>
          <p className="text-xs text-[#9AAFA5] mt-1">
            Step 03 Identity Foundation: PBKDF2-SHA512 hashed passwords, JWT Bearer access tokens, rotated refresh tokens, and multi-device session tracking.
          </p>
        </div>

        {/* Quick Demo Account Selector */}
        <div className="flex items-center gap-2">
          <span className="text-xs text-[#9AAFA5]">Switch Persona:</span>
          <button
            onClick={() => {
              switchDemoAccount('user');
              addLog('Switched active persona to Standard User: Amina Yusuf');
            }}
            className="px-3 py-1.5 rounded-lg bg-[#0F1411] border border-[#24322B] hover:border-[#0F5A38] text-xs font-semibold text-white"
          >
            👤 User (Amina)
          </button>
          <button
            onClick={() => {
              switchDemoAccount('admin');
              addLog('Switched active persona to System Administrator: Abubakar Sadiq');
            }}
            className="px-3 py-1.5 rounded-lg bg-[#0F1411] border border-[#24322B] hover:border-[#D4AF37] text-xs font-semibold text-[#D4AF37]"
          >
            🛡️ Admin (Sadiq)
          </button>
          <button
            onClick={() => {
              switchDemoAccount('moderator');
              addLog('Switched active persona to Moderator: Fatima Bello');
            }}
            className="px-3 py-1.5 rounded-lg bg-[#0F1411] border border-[#24322B] hover:border-[#419E70] text-xs font-semibold text-[#419E70]"
          >
            ⚖️ Mod (Fatima)
          </button>
        </div>
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="flex border-b border-[#24322B] gap-4">
        <button
          onClick={() => setActiveSubTab('profile')}
          className={`pb-2 text-xs font-bold transition-all border-b-2 ${
            activeSubTab === 'profile'
              ? 'border-[#0F5A38] text-white'
              : 'border-transparent text-[#9AAFA5] hover:text-white'
          }`}
        >
          Active Identity & Profile
        </button>
        <button
          onClick={() => setActiveSubTab('privacy-settings')}
          className={`pb-2 text-xs font-bold transition-all border-b-2 ${
            activeSubTab === 'privacy-settings'
              ? 'border-[#0F5A38] text-white'
              : 'border-transparent text-[#9AAFA5] hover:text-white'
          }`}
        >
          Privacy & App Settings (Step 04)
        </button>
        <button
          onClick={() => setActiveSubTab('sessions')}
          className={`pb-2 text-xs font-bold transition-all border-b-2 ${
            activeSubTab === 'sessions'
              ? 'border-[#0F5A38] text-white'
              : 'border-transparent text-[#9AAFA5] hover:text-white'
          }`}
        >
          Device Sessions ({activeSessions.length})
        </button>
        <button
          onClick={() => setActiveSubTab('sandbox')}
          className={`pb-2 text-xs font-bold transition-all border-b-2 ${
            activeSubTab === 'sandbox'
              ? 'border-[#0F5A38] text-white'
              : 'border-transparent text-[#9AAFA5] hover:text-white'
          }`}
        >
          Register & Auth Sandbox
        </button>
        <button
          onClick={() => setActiveSubTab('jwt-inspector')}
          className={`pb-2 text-xs font-bold transition-all border-b-2 ${
            activeSubTab === 'jwt-inspector'
              ? 'border-[#0F5A38] text-white'
              : 'border-transparent text-[#9AAFA5] hover:text-white'
          }`}
        >
          Live JWT Token Inspector
        </button>
        <button
          onClick={() => setActiveSubTab('crypto')}
          className={`pb-2 text-xs font-bold transition-all border-b-2 ${
            activeSubTab === 'crypto'
              ? 'border-[#0F5A38] text-white'
              : 'border-transparent text-[#9AAFA5] hover:text-white'
          }`}
        >
          PBKDF2 Crypto Laboratory
        </button>
      </div>

      {/* 1. ACTIVE IDENTITY & PROFILE TAB */}
      {activeSubTab === 'profile' && user && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="p-6 rounded-2xl bg-[#161E1A] border border-[#24322B] text-center space-y-4">
            <div className="relative inline-block">
              <Avatar name={user.fullName} size="xl" status="online" />
              {user.isVerified && (
                <div className="absolute -bottom-1 -right-1 w-6 h-6 bg-[#0F5A38] border-2 border-[#161E1A] rounded-full flex items-center justify-center text-[#D4AF37]">
                  <CheckCircle2 className="w-4 h-4 stroke-[3]" />
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center justify-center gap-2">
                <h3 className="text-base font-bold text-white">{user.fullName}</h3>
                <Badge
                  variant={user.role === 'admin' ? 'accent' : user.role === 'moderator' ? 'primary' : 'neutral'}
                  size="sm"
                >
                  {user.role.toUpperCase()}
                </Badge>
              </div>
              <p className="text-xs font-mono text-[#D4AF37]">@{user.handle}</p>
              <p className="text-xs font-mono text-[#9AAFA5]">{user.phoneNumber}</p>
            </div>

            <div className="p-3 rounded-xl bg-[#0F1411] border border-[#24322B] text-left text-xs space-y-1.5">
              <div className="text-[10px] font-mono uppercase text-[#677E73]">Account Status</div>
              <div className="flex items-center justify-between">
                <span className="text-[#D2E8DD]">Security Verification</span>
                <span className="text-[#10B981] font-semibold">{user.isVerified ? 'VERIFIED' : 'PENDING'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#D2E8DD]">Member Since</span>
                <span className="font-mono text-[#9AAFA5]">{new Date(user.createdAt).toLocaleDateString()}</span>
              </div>
            </div>

            <Button
              variant="destructive"
              size="sm"
              fullWidth
              leftIcon={<LogOut className="w-4 h-4" />}
              onClick={() => {
                logout();
                addLog('User signed out.');
              }}
            >
              Sign Out
            </Button>
          </div>

          <div className="lg:col-span-2 space-y-4">
            <Card title="Database Record (PostgreSQL `accounts` & `profiles` Mapping)">
              <div className="space-y-2">
                <pre className="p-3 rounded-xl bg-[#0F1411] border border-[#24322B] text-xs font-mono text-[#419E70] overflow-x-auto">
                  {JSON.stringify(user, null, 2)}
                </pre>
              </div>
            </Card>

            <Card title="Privacy Settings">
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-2.5 rounded-lg bg-[#0F1411] border border-[#24322B]">
                  <span className="text-[#9AAFA5]">Phone Number Visibility</span>
                  <div className="font-bold text-white capitalize">{user.privacy.phoneNumberVisibility}</div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#0F1411] border border-[#24322B]">
                  <span className="text-[#9AAFA5]">Last Seen Visibility</span>
                  <div className="font-bold text-white capitalize">{user.privacy.lastSeenVisibility}</div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#0F1411] border border-[#24322B]">
                  <span className="text-[#9AAFA5]">Online Status Visibility</span>
                  <div className="font-bold text-white capitalize">{user.privacy.onlineStatusVisibility}</div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#0F1411] border border-[#24322B]">
                  <span className="text-[#9AAFA5]">Read Receipts</span>
                  <div className="font-bold text-[#10B981]">{user.privacy.readReceiptsEnabled ? 'ENABLED' : 'DISABLED'}</div>
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* PRIVACY & SETTINGS TAB (STEP 04) */}
      {activeSubTab === 'privacy-settings' && user && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card
            title="Privacy & Visibility Matrix (Step 04)"
            subtitle="Server-enforced visibility rules with mutual reciprocity"
          >
            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-xl bg-[#0F1411] border border-[#24322B] space-y-2">
                <div className="text-[10px] font-mono text-[#D4AF37] uppercase">Current Privacy Record</div>
                <pre className="text-xs font-mono text-[#419E70] overflow-x-auto">
                  {JSON.stringify(user.privacy, null, 2)}
                </pre>
              </div>

              <div className="p-3 rounded-xl bg-[#0F1411] border border-[#24322B] space-y-1">
                <div className="font-bold text-white">Mutual Reciprocity Rule:</div>
                <p className="text-[11px] text-[#9AAFA5]">
                  When a user configures `lastSeenVisibility` to `NOBODY`, the system hides their last seen timestamp AND filters other users' last seen timestamps when viewed by this user.
                </p>
              </div>
            </div>
          </Card>

          <Card
            title="Account Settings & Lifecycle (Step 04)"
            subtitle="App preferences, PBKDF2 password updates, deactivation, and 30-day deletion"
          >
            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-xl bg-[#0F1411] border border-[#24322B] space-y-2">
                <div className="text-[10px] font-mono text-[#D4AF37] uppercase">Account Preferences</div>
                <pre className="text-xs font-mono text-[#419E70] overflow-x-auto">
                  {JSON.stringify(user.settings || { themePreference: 'dark', languagePreference: 'en' }, null, 2)}
                </pre>
              </div>

              <div className="p-3 rounded-xl bg-[#0F1411] border border-[#24322B] space-y-1.5">
                <div className="font-bold text-white">Lifecycle Security Policies:</div>
                <ul className="list-disc list-inside text-[11px] text-[#9AAFA5] space-y-1">
                  <li>Password change immediately revokes all other active device sessions.</li>
                  <li>Temporary deactivation hides profile until the next authenticated login.</li>
                  <li>Account deletion schedules a 30-day grace period with confirmation phrase.</li>
                </ul>
              </div>
            </div>
          </Card>
        </div>
      )}


      {/* 2. DEVICE SESSIONS TAB */}
      {activeSubTab === 'sessions' && (
        <Card
          title="Multi-Device Session Management (PostgreSQL `device_sessions` Table)"
          subtitle="Tracks concurrent mobile, web, and desktop sessions with token hashes and last active heartbeats."
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs text-[#9AAFA5] pb-2 border-b border-[#24322B]">
              <span>Active Sessions ({activeSessions.length})</span>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                onClick={() => {
                  refreshActiveSessions();
                  addLog('Refreshed active sessions from store.');
                }}
              >
                Refresh List
              </Button>
            </div>

            <div className="space-y-2.5">
              {activeSessions.map((s) => {
                const isCurrent = session?.id === s.id;
                return (
                  <div
                    key={s.id}
                    className={`p-3.5 rounded-xl border flex items-center justify-between ${
                      isCurrent
                        ? 'bg-[#0F1411] border-[#0F5A38]'
                        : 'bg-[#161E1A] border-[#24322B]'
                    }`}
                  >
                    <div className="flex items-center gap-3.5">
                      <div className="p-2.5 rounded-xl bg-[#1E2823]">
                        {s.platform === DevicePlatform.ANDROID || s.platform === DevicePlatform.IOS ? (
                          <Smartphone className="w-4 h-4 text-[#419E70]" />
                        ) : (
                          <Laptop className="w-4 h-4 text-[#D4AF37]" />
                        )}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-white">{s.deviceName}</span>
                          {isCurrent && (
                            <span className="text-[10px] font-mono text-[#D4AF37] bg-[#D4AF37]/10 px-1.5 py-0.5 rounded border border-[#D4AF37]/30">
                              THIS SESSION
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono text-[#9AAFA5] space-x-2">
                          <span>IP: {s.ipAddress}</span>
                          <span>•</span>
                          <span>Platform: {s.platform.toUpperCase()}</span>
                          <span>•</span>
                          <span>Last Active: {new Date(s.lastActiveAt).toLocaleTimeString()}</span>
                        </div>
                        <div className="text-[10px] font-mono text-[#677E73]">
                          Session UUID: {s.id}
                        </div>
                      </div>
                    </div>

                    {!isCurrent && (
                      <Button
                        variant="destructive"
                        size="sm"
                        leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                        onClick={async () => {
                          const ok = await revokeSession(s.id);
                          if (ok) addLog(`Revoked session ID: ${s.id}`);
                        }}
                      >
                        Revoke
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </Card>
      )}

      {/* 3. REGISTER & AUTH SANDBOX TAB */}
      {activeSubTab === 'sandbox' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card title="Live Registration Simulation">
            <form onSubmit={handleCreateTestUser} className="space-y-3.5">
              <Input
                label="Full Name"
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
                required
                fullWidth
              />
              <Input
                label="Nigerian Phone Number"
                value={regPhone}
                onChange={(e) => setRegPhone(e.target.value)}
                hint="Validates Nigerian mobile formats (+234...)"
                required
                fullWidth
              />
              <Input
                label="Handle / Username"
                value={regHandle}
                onChange={(e) => setRegHandle(e.target.value)}
                required
                fullWidth
              />
              <Input
                label="Password"
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                isPassword
                hint="Enforces 8+ chars with digits & letters"
                required
                fullWidth
              />
              <Button type="submit" variant="primary" size="md" fullWidth leftIcon={<UserPlus className="w-4 h-4" />}>
                Register & Issue Session
              </Button>
            </form>
          </Card>

          <Card title="Live Authentication Event Log">
            <div className="h-72 p-3 rounded-xl bg-[#0F1411] border border-[#24322B] font-mono text-xs overflow-y-auto space-y-1.5 text-[#D2E8DD]">
              {sandboxActionLog.map((log, idx) => (
                <div key={idx} className="border-b border-[#24322B]/40 pb-1">
                  {log}
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* 4. LIVE JWT TOKEN INSPECTOR */}
      {activeSubTab === 'jwt-inspector' && tokens && (
        <div className="space-y-4">
          <Card title="Active Signed Access Token (HMAC-SHA256)">
            <div className="space-y-4">
              <div>
                <span className="text-[10px] font-mono uppercase text-[#677E73]">Raw Access Token</span>
                <div className="p-3 rounded-xl bg-[#0F1411] border border-[#24322B] text-xs font-mono text-[#D4AF37] break-all">
                  {tokens.accessToken}
                </div>
              </div>

              {decodedJwt && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <span className="text-[10px] font-mono uppercase text-[#677E73]">JWT Header</span>
                    <pre className="p-3 rounded-xl bg-[#0F1411] border border-[#24322B] text-xs font-mono text-[#419E70]">
                      {JSON.stringify(decodedJwt.header, null, 2)}
                    </pre>
                  </div>
                  <div>
                    <span className="text-[10px] font-mono uppercase text-[#677E73]">JWT Claims Payload</span>
                    <pre className="p-3 rounded-xl bg-[#0F1411] border border-[#24322B] text-xs font-mono text-[#419E70]">
                      {JSON.stringify(decodedJwt.payload, null, 2)}
                    </pre>
                  </div>
                </div>
              )}

              <div>
                <span className="text-[10px] font-mono uppercase text-[#677E73]">Refresh Token (Raw & SHA-256 Hash in Database)</span>
                <div className="p-3 rounded-xl bg-[#0F1411] border border-[#24322B] text-xs font-mono text-[#9AAFA5] space-y-1">
                  <div><strong className="text-white">Client Token:</strong> {tokens.refreshToken}</div>
                  <div><strong className="text-white">SHA-256 Hash:</strong> {CryptoService.hashToken(tokens.refreshToken)}</div>
                </div>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* 5. CRYPTO LABORATORY TAB */}
      {activeSubTab === 'crypto' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card title="PBKDF2-SHA512 Password Hash Generator">
            <div className="space-y-3">
              <Input
                label="Raw Password Input"
                value={customPasswordToHash}
                onChange={(e) => setCustomPasswordToHash(e.target.value)}
                fullWidth
              />
              <Button variant="primary" size="sm" onClick={handleComputeHash}>
                Compute PBKDF2 Hash (100,000 Iterations)
              </Button>

              {hashResult && (
                <div className="p-3 rounded-xl bg-[#0F1411] border border-[#24322B] text-xs font-mono space-y-2">
                  <div>
                    <span className="text-[#677E73]">32-Byte Cryptographic Salt:</span>
                    <p className="text-[#D4AF37] break-all">{hashResult.salt}</p>
                  </div>
                  <div>
                    <span className="text-[#677E73]">64-Byte Derived Key Hash:</span>
                    <p className="text-[#419E70] break-all">{hashResult.hash}</p>
                  </div>
                </div>
              )}
            </div>
          </Card>

          <Card title="Constant-Time Verification Tester">
            <div className="space-y-3">
              <Input
                label="Password to Test"
                value={testPasswordToVerify}
                onChange={(e) => setTestPasswordToVerify(e.target.value)}
                fullWidth
              />
              <Button variant="secondary" size="sm" onClick={handleTestVerify}>
                Execute timingSafeEqual Verification
              </Button>

              {verifyResult !== null && (
                <div
                  className={`p-3 rounded-xl border text-xs font-bold flex items-center gap-2 ${
                    verifyResult
                      ? 'bg-[#0F5A38]/30 border-[#0F5A38] text-[#419E70]'
                      : 'bg-[#EF4444]/30 border-[#EF4444] text-[#EF4444]'
                  }`}
                >
                  {verifyResult ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                  <span>
                    {verifyResult ? 'Credentials Authenticated (Match)' : 'Authentication Failed (Mismatch)'}
                  </span>
                </div>
              )}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
};
