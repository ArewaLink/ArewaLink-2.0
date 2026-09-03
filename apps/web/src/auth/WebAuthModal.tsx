import React, { useState } from 'react';
import {
  Lock,
  User,
  Phone,
  Shield,
  AlertCircle,
  Check,
  Smartphone,
  Laptop,
} from 'lucide-react';
import {
  Dialog,
  Button,
  Input,
  Badge,
} from '../../../../packages/design-system/src/index.ts';
import { useAuth } from '../../../../src/context/AuthContext.tsx';
import { DevicePlatform } from '../../../../packages/shared-types/src/index.ts';

export interface WebAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultTab?: 'login' | 'register';
}

export const WebAuthModal: React.FC<WebAuthModalProps> = ({
  isOpen,
  onClose,
  defaultTab = 'login',
}) => {
  const { login, register, switchDemoAccount, isLoading, error, clearError } = useAuth();
  const [tab, setTab] = useState<'login' | 'register'>(defaultTab);

  // Login Form
  const [loginIdentifier, setLoginIdentifier] = useState('+234 801 234 5678');
  const [loginPassword, setLoginPassword] = useState('ArewaPass2026!');
  const [localError, setLocalError] = useState<string | null>(null);

  // Register Form
  const [regFullName, setRegFullName] = useState('');
  const [regPhone, setRegPhone] = useState('+234 ');
  const [regHandle, setRegHandle] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [agreeTerms, setAgreeTerms] = useState(true);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearError();

    const res = await login({
      identifier: loginIdentifier,
      password: loginPassword,
      deviceName: 'Chrome on macOS (Web Shell)',
      platform: DevicePlatform.WEB,
    });

    if (res.success) {
      onClose();
    } else if (res.error) {
      setLocalError(res.error);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearError();

    if (!agreeTerms) {
      setLocalError('Please accept the Terms of Service and Privacy Policy');
      return;
    }

    const res = await register({
      fullName: regFullName,
      phoneNumber: regPhone,
      handle: regHandle || undefined,
      password: regPassword,
      deviceName: 'Chrome on macOS (Web Shell)',
      platform: DevicePlatform.WEB,
    });

    if (res.success) {
      onClose();
    } else if (res.error) {
      setLocalError(res.error);
    }
  };

  const handleDemoLogin = async (role: 'user' | 'admin' | 'moderator') => {
    setLocalError(null);
    clearError();
    await switchDemoAccount(role);
    onClose();
  };

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title="ArewaLink Identity & Authentication"
      size="md"
    >
      <div className="space-y-4">
        {/* Mode Selector Tabs */}
        <div className="flex border-b border-[#24322B] pb-2">
          <button
            type="button"
            onClick={() => {
              setLocalError(null);
              setTab('login');
            }}
            className={`flex-1 pb-2 text-xs font-bold transition-all border-b-2 ${
              tab === 'login'
                ? 'border-[#0F5A38] text-white'
                : 'border-transparent text-[#9AAFA5] hover:text-white'
            }`}
          >
            Sign In to Account
          </button>
          <button
            type="button"
            onClick={() => {
              setLocalError(null);
              setTab('register');
            }}
            className={`flex-1 pb-2 text-xs font-bold transition-all border-b-2 ${
              tab === 'register'
                ? 'border-[#0F5A38] text-white'
                : 'border-transparent text-[#9AAFA5] hover:text-white'
            }`}
          >
            Create New Account
          </button>
        </div>

        {(localError || error) && (
          <div className="p-3 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/40 flex items-start gap-2.5 text-xs text-[#EF4444]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{localError || error}</span>
          </div>
        )}

        {/* 1. SIGN IN FORM */}
        {tab === 'login' && (
          <form onSubmit={handleLogin} className="space-y-3.5">
            <Input
              label="Phone Number, Username, or Email"
              placeholder="+234 801 234 5678 or amina_yusuf"
              value={loginIdentifier}
              onChange={(e) => setLoginIdentifier(e.target.value)}
              leftIcon={<User className="w-4 h-4" />}
              required
              fullWidth
            />

            <Input
              label="Password"
              placeholder="Enter your password"
              value={loginPassword}
              onChange={(e) => setLoginPassword(e.target.value)}
              isPassword
              leftIcon={<Lock className="w-4 h-4" />}
              required
              fullWidth
            />

            {/* Quick Demo Selector */}
            <div className="p-3 rounded-xl bg-[#0F1411] border border-[#24322B] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[#D4AF37]">
                  Instant Test Accounts:
                </span>
                <span className="text-[10px] text-[#677E73]">One-Click Auth</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => handleDemoLogin('user')}
                  className="px-2 py-1.5 rounded-lg bg-[#161E1A] border border-[#24322B] hover:border-[#0F5A38] text-xs font-semibold text-[#D2E8DD] text-center"
                >
                  👤 Standard User
                </button>
                <button
                  type="button"
                  onClick={() => handleDemoLogin('admin')}
                  className="px-2 py-1.5 rounded-lg bg-[#161E1A] border border-[#24322B] hover:border-[#D4AF37] text-xs font-semibold text-[#D4AF37] text-center"
                >
                  🛡️ SysAdmin
                </button>
                <button
                  type="button"
                  onClick={() => handleDemoLogin('moderator')}
                  className="px-2 py-1.5 rounded-lg bg-[#161E1A] border border-[#24322B] hover:border-[#419E70] text-xs font-semibold text-[#419E70] text-center"
                >
                  ⚖️ Moderator
                </button>
              </div>
            </div>

            <Button
              type="submit"
              variant="primary"
              size="md"
              fullWidth
              isLoading={isLoading}
            >
              Sign In
            </Button>
          </form>
        )}

        {/* 2. REGISTER FORM */}
        {tab === 'register' && (
          <form onSubmit={handleRegister} className="space-y-3">
            <Input
              label="Full Name"
              placeholder="e.g. Ibrahim Badamasi"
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
              hint="Format: +234 followed by 10 digits"
              required
              fullWidth
            />

            <Input
              label="Username / Handle (Optional)"
              placeholder="e.g. ibrahim_b"
              value={regHandle}
              onChange={(e) => setRegHandle(e.target.value)}
              hint="3-30 lowercase characters, numbers & _"
              fullWidth
            />

            <Input
              label="Password"
              placeholder="Min 8 characters (1 letter & 1 number)"
              value={regPassword}
              onChange={(e) => setRegPassword(e.target.value)}
              isPassword
              leftIcon={<Lock className="w-4 h-4" />}
              required
              fullWidth
            />

            <label className="flex items-start gap-2 text-xs text-[#9AAFA5] cursor-pointer pt-1">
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

            <Button
              type="submit"
              variant="primary"
              size="md"
              fullWidth
              isLoading={isLoading}
            >
              Create Account
            </Button>
          </form>
        )}
      </div>
    </Dialog>
  );
};
