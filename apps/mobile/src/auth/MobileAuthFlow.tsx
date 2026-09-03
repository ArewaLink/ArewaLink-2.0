import React, { useState } from 'react';
import {
  Shield,
  Smartphone,
  Lock,
  User,
  Phone,
  ArrowRight,
  Sparkles,
  Check,
  AlertCircle,
  KeyRound,
} from 'lucide-react';
import {
  Button,
  Input,
  Badge,
  Card,
} from '../../../../packages/design-system/src/index.ts';
import { useAuth } from '../../../../src/context/AuthContext.tsx';
import { DevicePlatform } from '../../../../packages/shared-types/src/index.ts';

export type MobileAuthScreen = 'welcome' | 'login' | 'register';

export const MobileAuthFlow: React.FC<{ onAuthenticated?: () => void }> = ({ onAuthenticated }) => {
  const { login, register, switchDemoAccount, error, clearError, isLoading } = useAuth();
  const [screen, setScreen] = useState<MobileAuthScreen>('welcome');

  // Login Form State
  const [loginIdentifier, setLoginIdentifier] = useState('+234 801 234 5678');
  const [loginPassword, setLoginPassword] = useState('ArewaPass2026!');
  const [localError, setLocalError] = useState<string | null>(null);

  // Register Form State
  const [regFullName, setRegFullName] = useState('');
  const [regPhone, setRegPhone] = useState('+234 ');
  const [regHandle, setRegHandle] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [agreeTerms, setAgreeTerms] = useState(true);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearError();

    const res = await login({
      identifier: loginIdentifier,
      password: loginPassword,
      deviceName: 'Tecno Camon 20 (Simulated Android)',
      platform: DevicePlatform.ANDROID,
    });

    if (res.success && onAuthenticated) {
      onAuthenticated();
    } else if (res.error) {
      setLocalError(res.error);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearError();

    if (!agreeTerms) {
      setLocalError('Please accept the ArewaLink Terms of Service and Privacy Policy');
      return;
    }

    const res = await register({
      fullName: regFullName,
      phoneNumber: regPhone,
      handle: regHandle || undefined,
      password: regPassword,
      deviceName: 'Tecno Camon 20 (Simulated Android)',
      platform: DevicePlatform.ANDROID,
    });

    if (res.success && onAuthenticated) {
      onAuthenticated();
    } else if (res.error) {
      setLocalError(res.error);
    }
  };

  const handleDemoSelect = async (role: 'user' | 'admin' | 'moderator') => {
    setLocalError(null);
    clearError();
    await switchDemoAccount(role);
    if (onAuthenticated) {
      onAuthenticated();
    }
  };

  return (
    <div className="h-full flex flex-col justify-between p-4 select-none">
      {/* 1. WELCOME SCREEN */}
      {screen === 'welcome' && (
        <div className="flex-1 flex flex-col justify-between py-6">
          <div className="text-center space-y-4 pt-4">
            {/* Logo Emblem */}
            <div className="w-16 h-16 mx-auto rounded-2xl bg-[#0F5A38] border-2 border-[#D4AF37] flex items-center justify-center font-bold text-[#D4AF37] text-2xl shadow-xl">
              AL
            </div>

            <div>
              <h1 className="text-xl font-black tracking-tight text-white">ArewaLink 2.0</h1>
              <p className="text-xs text-[#9AAFA5] mt-1">
                Fast, secure, culturally connected communication.
              </p>
            </div>

            {/* Feature Highlights */}
            <div className="space-y-2 pt-2 text-left">
              <div className="p-2.5 rounded-xl bg-[#161E1A] border border-[#24322B] flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#0F5A38]/20 flex items-center justify-center text-[#419E70] shrink-0">
                  <Shield className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-white">End-to-End Cryptography</div>
                  <div className="text-[10px] text-[#9AAFA5]">PBKDF2-SHA512 identity protection</div>
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-[#161E1A] border border-[#24322B] flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#D4AF37]/20 flex items-center justify-center text-[#D4AF37] shrink-0">
                  <Smartphone className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-white">Multi-Device Sessions</div>
                  <div className="text-[10px] text-[#9AAFA5]">Seamless sync across mobile, tablet & web</div>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Actions */}
          <div className="space-y-3 pt-4">
            <Button
              variant="primary"
              size="lg"
              fullWidth
              onClick={() => {
                setLocalError(null);
                setScreen('login');
              }}
              rightIcon={<ArrowRight className="w-4 h-4" />}
            >
              Sign In to Account
            </Button>

            <Button
              variant="outline"
              size="md"
              fullWidth
              onClick={() => {
                setLocalError(null);
                setScreen('register');
              }}
            >
              Create New Account
            </Button>

            {/* Quick Demo Login Bar */}
            <div className="pt-2">
              <div className="text-[10px] font-mono text-center text-[#677E73] uppercase tracking-wider mb-2">
                Quick Test Accounts
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => handleDemoSelect('user')}
                  className="px-2 py-1.5 rounded-lg bg-[#161E1A] border border-[#24322B] hover:border-[#0F5A38] text-[10px] font-semibold text-[#D2E8DD] text-center"
                >
                  👤 Amina (User)
                </button>
                <button
                  type="button"
                  onClick={() => handleDemoSelect('admin')}
                  className="px-2 py-1.5 rounded-lg bg-[#161E1A] border border-[#24322B] hover:border-[#D4AF37] text-[10px] font-semibold text-[#D4AF37] text-center"
                >
                  🛡️ Sadiq (Admin)
                </button>
                <button
                  type="button"
                  onClick={() => handleDemoSelect('moderator')}
                  className="px-2 py-1.5 rounded-lg bg-[#161E1A] border border-[#24322B] hover:border-[#419E70] text-[10px] font-semibold text-[#419E70] text-center"
                >
                  ⚖️ Mod
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. LOGIN SCREEN */}
      {screen === 'login' && (
        <form onSubmit={handleLoginSubmit} className="flex-1 flex flex-col justify-between py-2">
          <div className="space-y-4">
            <div>
              <button
                type="button"
                onClick={() => setScreen('welcome')}
                className="text-[11px] text-[#D4AF37] hover:underline flex items-center gap-1 mb-2"
              >
                ← Back
              </button>
              <h2 className="text-base font-bold text-white">Welcome Back</h2>
              <p className="text-[11px] text-[#9AAFA5]">
                Enter your Nigerian phone number (+234...), handle, or email.
              </p>
            </div>

            {(localError || error) && (
              <div className="p-2.5 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/40 flex items-start gap-2 text-xs text-[#EF4444]">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{localError || error}</span>
              </div>
            )}

            <div className="space-y-3">
              <Input
                label="Phone Number, Handle, or Email"
                placeholder="+234 801 234 5678 or amina_yusuf"
                value={loginIdentifier}
                onChange={(e) => setLoginIdentifier(e.target.value)}
                leftIcon={<User className="w-4 h-4" />}
                required
                fullWidth
              />

              <Input
                label="Password"
                placeholder="Enter account password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                isPassword
                leftIcon={<Lock className="w-4 h-4" />}
                required
                fullWidth
              />
            </div>

            {/* Quick Demo Pill Helper */}
            <div className="p-2.5 rounded-lg bg-[#0F1411] border border-[#24322B] text-[10px] space-y-1">
              <span className="font-semibold text-[#D4AF37]">Demo Credentials Preset:</span>
              <div className="text-[#9AAFA5] font-mono">Phone: +234 801 234 5678</div>
              <div className="text-[#9AAFA5] font-mono">Password: ArewaPass2026!</div>
            </div>
          </div>

          <div className="space-y-2 pt-4">
            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              isLoading={isLoading}
            >
              Sign In
            </Button>

            <div className="text-center">
              <button
                type="button"
                onClick={() => {
                  setLocalError(null);
                  setScreen('register');
                }}
                className="text-xs text-[#9AAFA5] hover:text-white"
              >
                Don't have an account? <span className="text-[#D4AF37] font-semibold">Register</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* 3. REGISTER SCREEN */}
      {screen === 'register' && (
        <form onSubmit={handleRegisterSubmit} className="flex-1 flex flex-col justify-between py-1 overflow-y-auto">
          <div className="space-y-3">
            <div>
              <button
                type="button"
                onClick={() => setScreen('welcome')}
                className="text-[11px] text-[#D4AF37] hover:underline flex items-center gap-1 mb-1"
              >
                ← Back
              </button>
              <h2 className="text-base font-bold text-white">Create Account</h2>
              <p className="text-[11px] text-[#9AAFA5]">
                Join ArewaLink with your verified phone number.
              </p>
            </div>

            {(localError || error) && (
              <div className="p-2 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/40 flex items-start gap-2 text-xs text-[#EF4444]">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{localError || error}</span>
              </div>
            )}

            <div className="space-y-2.5">
              <Input
                label="Full Name"
                placeholder="e.g. Usman Danfodiyo"
                value={regFullName}
                onChange={(e) => setRegFullName(e.target.value)}
                leftIcon={<User className="w-4 h-4" />}
                required
                fullWidth
              />

              <Input
                label="Nigerian Phone Number"
                placeholder="+234 803 123 4567"
                value={regPhone}
                onChange={(e) => setRegPhone(e.target.value)}
                leftIcon={<Phone className="w-4 h-4" />}
                hint="Standard Nigerian mobile format"
                required
                fullWidth
              />

              <Input
                label="Username / Handle (Optional)"
                placeholder="e.g. usman_k"
                value={regHandle}
                onChange={(e) => setRegHandle(e.target.value)}
                hint="3-30 characters (letters, numbers, _)"
                fullWidth
              />

              <Input
                label="Password"
                placeholder="Min 8 chars, 1 letter, 1 number"
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                isPassword
                leftIcon={<Lock className="w-4 h-4" />}
                required
                fullWidth
              />

              <label className="flex items-start gap-2 text-[10px] text-[#9AAFA5] cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={agreeTerms}
                  onChange={(e) => setAgreeTerms(e.target.checked)}
                  className="mt-0.5 rounded border-[#24322B] text-[#0F5A38] focus:ring-[#0F5A38]"
                />
                <span>
                  I agree to the ArewaLink Terms of Service and Privacy Policy.
                </span>
              </label>
            </div>
          </div>

          <div className="space-y-2 pt-3">
            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              isLoading={isLoading}
            >
              Create Account
            </Button>

            <div className="text-center">
              <button
                type="button"
                onClick={() => {
                  setLocalError(null);
                  setScreen('login');
                }}
                className="text-xs text-[#9AAFA5] hover:text-white"
              >
                Already have an account? <span className="text-[#D4AF37] font-semibold">Sign In</span>
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
};
