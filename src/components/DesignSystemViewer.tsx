import React, { useState } from 'react';
import { colors } from '../../packages/design-system/src/tokens/colors.ts';
import { typography } from '../../packages/design-system/src/tokens/typography.ts';
import { spacing, radii, elevation } from '../../packages/design-system/src/tokens/spacing.ts';
import { Copy, Check, Sparkles, Type, Sliders } from 'lucide-react';

export const DesignSystemViewer: React.FC = () => {
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  const copyToClipboard = (tokenName: string, value: string) => {
    navigator.clipboard.writeText(value);
    setCopiedToken(tokenName);
    setTimeout(() => setCopiedToken(null), 2000);
  };

  return (
    <div className="space-y-10">
      {/* Intro Header */}
      <div className="bg-[#161E1A] p-6 rounded-xl border border-[#24322B] flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#D4AF37]" />
            Centralized Design Language & Tokens
          </h2>
          <p className="text-xs text-[#9AAFA5] mt-1">
            Built from Northern Nigerian Arewa Green (#0F5A38), Sahara Gold (#D4AF37), and mathematical typographic scales.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-[#419E70] bg-[#0F5A38]/20 px-3 py-1.5 rounded-lg border border-[#0F5A38]/40">
          <span>Cross-Platform Parity (Web / Flutter / Admin)</span>
        </div>
      </div>

      {/* 1. Primary Colors: Arewa Green */}
      <div className="space-y-4">
        <div>
          <h3 className="text-sm font-bold text-white uppercase tracking-wider">
            Primary Palette — Arewa Green
          </h3>
          <p className="text-xs text-[#9AAFA5]">
            Represents growth, vitality, and Northern Nigerian cultural heritage.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 md:grid-cols-10 gap-2">
          {Object.entries(colors.primary).map(([step, hex]) => (
            <button
              key={step}
              id={`color-primary-${step}`}
              onClick={() => copyToClipboard(`primary.${step}`, hex)}
              className="p-2 rounded-lg bg-[#161E1A] border border-[#24322B] hover:border-[#0F5A38] text-left transition-all group"
            >
              <div
                className="w-full h-12 rounded-md mb-2 shadow-inner flex items-center justify-center text-[10px] font-bold"
                style={{ backgroundColor: hex, color: parseInt(step) > 400 ? '#FFFFFF' : '#0F1411' }}
              >
                {step === '600' ? 'BRAND' : ''}
              </div>
              <div className="text-xs font-bold text-white">500/{step}</div>
              <div className="text-[10px] text-[#9AAFA5] font-mono flex items-center justify-between">
                <span>{hex}</span>
                {copiedToken === `primary.${step}` ? (
                  <Check className="w-3 h-3 text-[#10B981]" />
                ) : (
                  <Copy className="w-3 h-3 opacity-0 group-hover:opacity-100" />
                )}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* 2. Accent Colors: Sahara Gold */}
      <div className="space-y-4">
        <div>
          <h3 className="text-sm font-bold text-white uppercase tracking-wider">
            Accent Palette — Sahara Gold
          </h3>
          <p className="text-xs text-[#9AAFA5]">
            Represents warmth, dignity, sunlit savanna, and premium accents.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 md:grid-cols-10 gap-2">
          {Object.entries(colors.accent).map(([step, hex]) => (
            <button
              key={step}
              id={`color-accent-${step}`}
              onClick={() => copyToClipboard(`accent.${step}`, hex)}
              className="p-2 rounded-lg bg-[#161E1A] border border-[#24322B] hover:border-[#D4AF37] text-left transition-all group"
            >
              <div
                className="w-full h-12 rounded-md mb-2 shadow-inner flex items-center justify-center text-[10px] font-bold"
                style={{ backgroundColor: hex, color: parseInt(step) > 600 ? '#FFFFFF' : '#0F1411' }}
              >
                {step === '500' ? 'ACCENT' : ''}
              </div>
              <div className="text-xs font-bold text-white">500/{step}</div>
              <div className="text-[10px] text-[#9AAFA5] font-mono flex items-center justify-between">
                <span>{hex}</span>
                {copiedToken === `accent.${step}` ? (
                  <Check className="w-3 h-3 text-[#10B981]" />
                ) : (
                  <Copy className="w-3 h-3 opacity-0 group-hover:opacity-100" />
                )}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* 3. Surface & Neutral Contrast Tokens */}
      <div className="space-y-4">
        <div>
          <h3 className="text-sm font-bold text-white uppercase tracking-wider">
            Surface & Theme Neutrals
          </h3>
          <p className="text-xs text-[#9AAFA5]">
            Carefully calibrated slate & sand undertones for crisp dark and light rendering.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Dark Surface Card */}
          <div className="p-5 rounded-xl bg-[#0F1411] border border-[#24322B] space-y-3">
            <span className="text-xs font-bold text-[#D4AF37] uppercase tracking-wider">
              Dark Mode Surfaces
            </span>
            <div className="space-y-2 text-xs">
              <div className="p-3 rounded-lg bg-[#161E1A] border border-[#24322B] flex justify-between items-center">
                <span className="text-[#F0F4F2]">Elevated Card (#161E1A)</span>
                <span className="text-[#9AAFA5] font-mono">surface.dark.card</span>
              </div>
              <div className="p-3 rounded-lg bg-[#0F1411] border border-[#24322B] flex justify-between items-center">
                <span className="text-[#F0F4F2]">Background Canvas (#0F1411)</span>
                <span className="text-[#9AAFA5] font-mono">surface.dark.bg</span>
              </div>
              <div className="p-3 rounded-lg bg-[#1C2722] border border-[#24322B] flex justify-between items-center">
                <span className="text-[#F0F4F2]">Hover Surface (#1C2722)</span>
                <span className="text-[#9AAFA5] font-mono">surface.dark.cardHover</span>
              </div>
            </div>
          </div>

          {/* Light Surface Card */}
          <div className="p-5 rounded-xl bg-[#F8FAF9] text-[#141D18] border border-[#E2E8E5] space-y-3">
            <span className="text-xs font-bold text-[#0F5A38] uppercase tracking-wider">
              Light Mode Surfaces
            </span>
            <div className="space-y-2 text-xs">
              <div className="p-3 rounded-lg bg-white border border-[#E2E8E5] flex justify-between items-center">
                <span className="text-[#141D18] font-medium">Card Surface (#FFFFFF)</span>
                <span className="text-[#4F655A] font-mono">surface.light.card</span>
              </div>
              <div className="p-3 rounded-lg bg-[#F8FAF9] border border-[#E2E8E5] flex justify-between items-center">
                <span className="text-[#141D18] font-medium">Background Canvas (#F8FAF9)</span>
                <span className="text-[#4F655A] font-mono">surface.light.bg</span>
              </div>
              <div className="p-3 rounded-lg bg-[#F2F6F4] border border-[#E2E8E5] flex justify-between items-center">
                <span className="text-[#141D18] font-medium">Hover Surface (#F2F6F4)</span>
                <span className="text-[#4F655A] font-mono">surface.light.cardHover</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 4. Typography Scale */}
      <div className="space-y-4">
        <div>
          <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <Type className="w-4 h-4 text-[#D4AF37]" />
            Typography Hierarchy (Plus Jakarta Sans)
          </h3>
          <p className="text-xs text-[#9AAFA5]">
            Display & body typography with regional character testing.
          </p>
        </div>

        <div className="p-5 rounded-xl bg-[#161E1A] border border-[#24322B] space-y-4">
          <div className="border-b border-[#24322B] pb-3 flex justify-between items-baseline">
            <span className="text-2xl font-extrabold text-white">Barka da zuwa ArewaLink</span>
            <span className="text-xs text-[#9AAFA5] font-mono">fontSize.2xl (24px / 32px)</span>
          </div>
          <div className="border-b border-[#24322B] pb-3 flex justify-between items-baseline">
            <span className="text-xl font-bold text-white">Sannu! Ina kwana, lafiya lau?</span>
            <span className="text-xs text-[#9AAFA5] font-mono">fontSize.xl (20px / 28px)</span>
          </div>
          <div className="border-b border-[#24322B] pb-3 flex justify-between items-baseline">
            <span className="text-base text-[#F0F4F2]">Modern real-time communication platform for communities.</span>
            <span className="text-xs text-[#9AAFA5] font-mono">fontSize.base (16px / 24px)</span>
          </div>
          <div className="flex justify-between items-baseline">
            <code className="text-xs font-mono text-[#D4AF37]">msg_01h8x9p2k4_uuid_verified</code>
            <span className="text-xs text-[#9AAFA5] font-mono">JetBrains Mono (12px / 16px)</span>
          </div>
        </div>
      </div>

      {/* 5. Spacing, Radii & Elevations */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 rounded-xl bg-[#161E1A] border border-[#24322B] space-y-2">
          <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 text-[#419E70]" />
            Spacing Tokens
          </h4>
          <div className="grid grid-cols-2 gap-1 text-[11px] font-mono text-[#9AAFA5]">
            {Object.entries(spacing).map(([k, v]) => (
              <div key={k} className="p-1 rounded bg-[#0F1411] flex justify-between">
                <span>space.{k}</span>
                <span className="text-white">{v}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[#161E1A] border border-[#24322B] space-y-2">
          <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 text-[#419E70]" />
            Border Radii
          </h4>
          <div className="grid grid-cols-1 gap-1 text-[11px] font-mono text-[#9AAFA5]">
            {Object.entries(radii).map(([k, v]) => (
              <div key={k} className="p-1.5 rounded bg-[#0F1411] flex justify-between items-center">
                <span>radii.{k}</span>
                <span className="text-white font-bold">{v}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[#161E1A] border border-[#24322B] space-y-2">
          <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 text-[#419E70]" />
            Shadow Elevations
          </h4>
          <div className="grid grid-cols-1 gap-1 text-[11px] font-mono text-[#9AAFA5]">
            {Object.entries(elevation).map(([k, v]) => (
              <div key={k} className="p-1.5 rounded bg-[#0F1411] flex justify-between items-center">
                <span>elevation.{k}</span>
                <span className="text-white font-bold">{k}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
