import React from 'react';
import { TabType } from '../types/console.ts';
import {
  Sparkles,
  Globe,
  Smartphone,
  ShieldAlert,
  Palette,
  Layers,
  FileCode2,
  Database,
  CheckCircle2,
  BookOpen,
  ShieldCheck,
  KeyRound,
  Bell,
} from 'lucide-react';

interface HeaderProps {
  activeTab: TabType;
  setActiveTab: (tab: TabType) => void;
}

export const Header: React.FC<HeaderProps> = ({ activeTab, setActiveTab }) => {
  const tabs: Array<{ id: TabType; label: string; icon: React.ReactNode; isNew?: boolean }> = [
    { id: 'alert-center', label: 'Alert Center', icon: <Bell className="w-4 h-4" />, isNew: true },
    { id: 'auth-identity', label: 'Auth & Identity', icon: <KeyRound className="w-4 h-4" /> },
    { id: 'components', label: 'Component Catalog', icon: <Sparkles className="w-4 h-4" /> },
    { id: 'web-shell', label: 'Web Shell', icon: <Globe className="w-4 h-4" /> },
    { id: 'mobile-shell', label: 'Mobile Shell', icon: <Smartphone className="w-4 h-4" /> },
    { id: 'admin-shell', label: 'Admin Shell', icon: <ShieldAlert className="w-4 h-4" /> },
    { id: 'design-system', label: 'Design Tokens', icon: <Palette className="w-4 h-4" /> },
    { id: 'ecosystem', label: 'Architecture Tree', icon: <Layers className="w-4 h-4" /> },
    { id: 'contracts', label: 'API Contracts', icon: <FileCode2 className="w-4 h-4" /> },
    { id: 'database', label: 'Database & Infra', icon: <Database className="w-4 h-4" /> },
    { id: 'verification', label: 'Verification Tests', icon: <CheckCircle2 className="w-4 h-4" /> },
    { id: 'documentation', label: 'Specifications', icon: <BookOpen className="w-4 h-4" /> },
  ];

  return (
    <header className="border-b border-[#24322B] bg-[#0F1411]/95 backdrop-blur sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-20">
          {/* Logo & Product Identity */}
          <div className="flex items-center space-x-4">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#0F5A38] to-[#1B8A5A] p-0.5 shadow-md flex items-center justify-center border border-[#D4AF37]/40">
              <div className="w-full h-full bg-[#0F1411] rounded-[10px] flex items-center justify-center">
                <span className="font-extrabold text-[#D4AF37] text-lg tracking-wider">AL</span>
              </div>
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h1 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
                  ArewaLink <span className="text-[#D4AF37]">2.0</span>
                </h1>
                <span className="px-2 py-0.5 text-xs font-semibold rounded bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40">
                  ROADMAP: STEP 45 IMPLEMENTED
                </span>
              </div>
              <p className="text-xs text-[#9AAFA5]">
                ENGINEERING CONSOLE / PRODUCT PREVIEW
              </p>
            </div>
          </div>

          {/* Status Indicators */}
          <div className="hidden md:flex items-center space-x-3">
            <div className="flex items-center space-x-2 bg-[#161E1A] px-3 py-1.5 rounded-lg border border-[#24322B] text-xs">
              <span className="text-[#9AAFA5]">Alert Engine:</span>
              <span className="font-semibold text-[#10B981]">VERIFIED</span>
            </div>
            <div className="flex items-center space-x-2.5 bg-[#161E1A] px-3.5 py-1.5 rounded-lg border border-[#0F5A38]/60 text-xs">
              <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />
              <div>
                <span className="text-[#9AAFA5] block text-[10px]">Current Stage Status:</span>
                    <span className="font-semibold text-[#D4AF37]">NEXT: STEP 46 NOT STARTED</span>
              </div>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex space-x-1 overflow-x-auto scrollbar-none border-t border-[#24322B]/60 py-2">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                id={`tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center space-x-2 px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition-all ${
                  isActive
                    ? 'bg-[#0F5A38] text-white shadow-sm border border-[#419E70]/30'
                    : 'text-[#9AAFA5] hover:text-white hover:bg-[#161E1A]'
                }`}
              >
                <span className={isActive ? 'text-[#D4AF37]' : 'text-[#9AAFA5]'}>{tab.icon}</span>
                <span>{tab.label}</span>
                {tab.isNew && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#D4AF37] shrink-0" />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
};
