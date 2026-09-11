import React, { useState } from 'react';
import { TabType } from './types/console.ts';
import { Header } from './components/Header.tsx';
import { ComponentCatalog } from './components/ComponentCatalog.tsx';
import { AuthIdentityExplorer } from './components/AuthIdentityExplorer.tsx';
import { AlertCenterExplorer } from './components/AlertCenterExplorer.tsx';
import { WebApplicationShell } from '../apps/web/src/shell/WebApplicationShell.tsx';
import { MobileSimulator } from './components/MobileSimulator.tsx';
import { AdminApplicationShell } from '../apps/admin/src/shell/AdminApplicationShell.tsx';
import { EcosystemOverview } from './components/EcosystemOverview.tsx';
import { DesignSystemViewer } from './components/DesignSystemViewer.tsx';
import { ContractsViewer } from './components/ContractsViewer.tsx';
import { DatabaseViewer } from './components/DatabaseViewer.tsx';
import { VerificationRunner } from './components/VerificationRunner.tsx';
import { DocsViewer } from './components/DocsViewer.tsx';
import { ShieldCheck, GitBranch } from 'lucide-react';
import {
  ThemeProvider,
  ToastProvider,
} from '../packages/design-system/src/index.ts';
import { AuthProvider } from './context/AuthContext.tsx';

export default function App() {
  const [activeTab, setActiveTab] = useState<TabType>('auth-identity');

  if (window.location.pathname === '/app' || window.location.pathname.startsWith('/app/')) {
    return (
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <WebApplicationShell />
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    );
  }

  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <div className="min-h-screen bg-[#0F1411] text-[#F0F4F2] flex flex-col font-sans selection:bg-[#0F5A38] selection:text-[#D4AF37]">
            {/* Top Global Header */}
            <Header activeTab={activeTab} setActiveTab={setActiveTab} />

            {/* Main Content Viewport */}
            <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
              {activeTab === 'alert-center' && <AlertCenterExplorer />}
              {activeTab === 'auth-identity' && <AuthIdentityExplorer />}
              {activeTab === 'components' && <ComponentCatalog />}
              {activeTab === 'web-shell' && <WebApplicationShell />}
              {activeTab === 'mobile-shell' && <MobileSimulator />}
              {activeTab === 'admin-shell' && <AdminApplicationShell />}
              {activeTab === 'design-system' && <DesignSystemViewer />}
              {activeTab === 'ecosystem' && <EcosystemOverview />}
              {activeTab === 'contracts' && <ContractsViewer />}
              {activeTab === 'database' && <DatabaseViewer />}
              {activeTab === 'verification' && <VerificationRunner />}
              {activeTab === 'documentation' && <DocsViewer />}
            </main>

            {/* Footer */}
            <footer className="border-t border-[#24322B] bg-[#0F1411] py-6 text-xs text-[#9AAFA5]">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row justify-between items-center gap-4">
                <div className="flex items-center space-x-2">
                  <span className="font-bold text-white">ArewaLink 2.0</span>
                  <span>—</span>
                  <span>Current roadmap position: Step 45 implemented</span>
                </div>

                <div className="flex items-center space-x-4">
                  <span className="flex items-center gap-1">
                    <GitBranch className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span className="font-mono">next: step-46-not-started</span>
                  </span>
                  <span className="flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span className="font-semibold text-[#D4AF37]">Step 45 Implemented</span>
                  </span>
                </div>
              </div>
            </footer>
          </div>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
