import React, { useState } from 'react';
import {
  Button,
  Input,
  Avatar,
  PresenceIndicator,
  DeliveryStatus,
  Badge,
  Chip,
  Card,
  CardHeader,
  CardContent,
  CardFooter,
  ListItem,
  Divider,
  LoadingIndicator,
  Skeleton,
  SkeletonCard,
  SkeletonListItem,
  Dialog,
  ConfirmDialog,
  BottomSheet,
  EmptyState,
  ErrorState,
  PermissionDeniedState,
  UnavailableState,
  useToast,
  UserPresenceStatus,
  MessageDeliveryStatus,
} from '../../packages/design-system/src/index.ts';
import {
  Layers,
  Sparkles,
  Send,
  Trash2,
  Bell,
  Search,
  Check,
  CheckCheck,
  AlertCircle,
  HelpCircle,
  Smartphone,
  Shield,
  Eye,
  Lock,
} from 'lucide-react';

export const ComponentCatalog: React.FC = () => {
  const toast = useToast();

  // Component Playground States
  const [btnLoading, setBtnLoading] = useState(false);
  const [inputText, setInputText] = useState('Amina Yusuf');
  const [inputPassword, setInputPassword] = useState('SecurePass123!');
  const [inputSearch, setInputSearch] = useState('Kano Community');
  const [inputError, setInputError] = useState('Invalid phone number format. Please use E.164 (+234...)');
  const [inputMultiline, setInputMultiline] = useState('Ina kwana! Sannu da aiki.');

  // Interactive Chips
  const [selectedChips, setSelectedChips] = useState<string[]>(['All Chats', 'Unread']);

  // Modals & Sheets
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [isSheetOpen, setIsSheetOpen] = useState(false);

  // Status Selector
  const [activePresence, setActivePresence] = useState<UserPresenceStatus>('online');
  const [activeDelivery, setActiveDelivery] = useState<MessageDeliveryStatus>('read');

  const toggleChip = (label: string) => {
    setSelectedChips((prev) =>
      prev.includes(label) ? prev.filter((c) => c !== label) : [...prev, label]
    );
  };

  return (
    <div className="space-y-8 pb-12">
      {/* Intro Header */}
      <div className="bg-[#161E1A] p-6 rounded-xl border border-[#24322B] flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#D4AF37]" />
            ArewaLink Reusable UI Component Library
          </h2>
          <p className="text-xs text-[#9AAFA5] mt-1">
            Production-grade shared design tokens and atomic components strictly following ArewaLink Green & Sahara Gold guidelines.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setBtnLoading(!btnLoading)}
          >
            {btnLoading ? 'Disable Loading States' : 'Simulate Loading States'}
          </Button>
        </div>
      </div>

      {/* 1. BUTTONS */}
      <Card>
        <CardHeader
          title="1. Buttons & Action Triggers"
          subtitle="All variants, sizes, and states including loading, icon integration, and disabled behaviors."
        />
        <CardContent>
          <div className="space-y-4">
            <div>
              <span className="text-xs font-semibold text-[#9AAFA5] block mb-2">Variant Scale:</span>
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="primary" isLoading={btnLoading} leftIcon={<Send className="w-4 h-4" />}>
                  Primary Action
                </Button>
                <Button variant="secondary" isLoading={btnLoading}>
                  Secondary
                </Button>
                <Button variant="accent" isLoading={btnLoading}>
                  Sahara Accent
                </Button>
                <Button variant="destructive" leftIcon={<Trash2 className="w-4 h-4" />}>
                  Destructive
                </Button>
                <Button variant="outline">Outline</Button>
                <Button variant="tertiary">Tertiary / Ghost</Button>
                <Button variant="primary" disabled>
                  Disabled
                </Button>
              </div>
            </div>

            <Divider />

            <div>
              <span className="text-xs font-semibold text-[#9AAFA5] block mb-2">Size Hierarchy:</span>
              <div className="flex flex-wrap items-center gap-3">
                <Button size="sm" variant="primary">Small (32px)</Button>
                <Button size="md" variant="primary">Medium (40px)</Button>
                <Button size="lg" variant="primary">Large (48px)</Button>
                <Button size="icon" variant="secondary" aria-label="Icon Button">
                  <Bell className="w-4 h-4 text-[#D4AF37]" />
                </Button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 2. INPUTS */}
      <Card>
        <CardHeader
          title="2. Inputs & Form Controls"
          subtitle="Text fields, password toggle, search with clear, validation errors, and multiline textareas."
        />
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              label="Standard Text Input"
              hint="Enter your full name as registered"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
            />

            <Input
              isPassword
              label="Password Input with Visibility Toggle"
              hint="Minimum 8 characters with at least 1 number"
              value={inputPassword}
              onChange={(e) => setInputPassword(e.target.value)}
            />

            <Input
              isSearch
              label="Search Input with Clear Trigger"
              placeholder="Search conversations..."
              value={inputSearch}
              onChange={(e) => setInputSearch(e.target.value)}
              onClear={() => setInputSearch('')}
            />

            <Input
              label="Validation Error State"
              error={inputError}
              value="+2340801234"
              onChange={(e) => setInputError('')}
            />

            <div className="md:col-span-2">
              <Input
                multiline
                rows={3}
                label="Multiline Textarea (Voice Note transcript / Message draft)"
                value={inputMultiline}
                onChange={(e) => setInputMultiline(e.target.value)}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 3. AVATARS & PRESENCE */}
      <Card>
        <CardHeader
          title="3. Avatars & Presence Indicators"
          subtitle="Sizes, initials fallback, group indicator, and realtime presence dots."
        />
        <CardContent>
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-4">
              <div className="text-center space-y-1">
                <Avatar name="Amina Yusuf" size="xs" status="online" />
                <div className="text-[10px] text-[#9AAFA5] font-mono">XS (24px)</div>
              </div>
              <div className="text-center space-y-1">
                <Avatar name="Bello Muhammad" size="sm" status="away" />
                <div className="text-[10px] text-[#9AAFA5] font-mono">SM (32px)</div>
              </div>
              <div className="text-center space-y-1">
                <Avatar name="Fatima Danladi" size="md" status="busy" />
                <div className="text-[10px] text-[#9AAFA5] font-mono">MD (40px)</div>
              </div>
              <div className="text-center space-y-1">
                <Avatar name="Ibrahim Kano" size="lg" status="offline" />
                <div className="text-[10px] text-[#9AAFA5] font-mono">LG (48px)</div>
              </div>
              <div className="text-center space-y-1">
                <Avatar name="Kano Engineering" size="xl" isGroup />
                <div className="text-[10px] text-[#9AAFA5] font-mono">XL Group (64px)</div>
              </div>
            </div>

            <Divider />

            <div>
              <span className="text-xs font-semibold text-[#9AAFA5] block mb-2">
                User Presence Badges:
              </span>
              <div className="flex flex-wrap items-center gap-3">
                <PresenceIndicator status="online" showLabel />
                <PresenceIndicator status="away" showLabel />
                <PresenceIndicator status="busy" showLabel />
                <PresenceIndicator status="offline" showLabel />
                <PresenceIndicator status="typing" showLabel />
              </div>
            </div>

            <div>
              <span className="text-xs font-semibold text-[#9AAFA5] block mb-2">
                Message Delivery Status Badges:
              </span>
              <div className="flex flex-wrap items-center gap-4 text-xs text-[#9AAFA5]">
                <span className="flex items-center gap-1.5 bg-[#0F1411] px-2.5 py-1 rounded border border-[#24322B]">
                  <DeliveryStatus status="sending" /> <span>Sending</span>
                </span>
                <span className="flex items-center gap-1.5 bg-[#0F1411] px-2.5 py-1 rounded border border-[#24322B]">
                  <DeliveryStatus status="sent" /> <span>Sent</span>
                </span>
                <span className="flex items-center gap-1.5 bg-[#0F1411] px-2.5 py-1 rounded border border-[#24322B]">
                  <DeliveryStatus status="delivered" /> <span>Delivered</span>
                </span>
                <span className="flex items-center gap-1.5 bg-[#0F1411] px-2.5 py-1 rounded border border-[#24322B]">
                  <DeliveryStatus status="read" /> <span className="text-[#10B981] font-semibold">Read</span>
                </span>
                <span className="flex items-center gap-1.5 bg-[#0F1411] px-2.5 py-1 rounded border border-[#24322B]">
                  <DeliveryStatus status="failed" /> <span className="text-[#EF4444] font-semibold">Failed</span>
                </span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 4. BADGES, CHIPS & LIST ITEMS */}
      <Card>
        <CardHeader
          title="4. Badges, Chips & Interactive List Items"
          subtitle="Atomic status pills, selectable filter chips, and conversation thread list items."
        />
        <CardContent>
          <div className="space-y-4">
            <div>
              <span className="text-xs font-semibold text-[#9AAFA5] block mb-2">Badges:</span>
              <div className="flex flex-wrap gap-2">
                <Badge variant="primary">Primary Badge</Badge>
                <Badge variant="accent">Sahara Gold</Badge>
                <Badge variant="success">Connected</Badge>
                <Badge variant="warning">Syncing</Badge>
                <Badge variant="error">Disconnected</Badge>
                <Badge variant="info">WebRTC</Badge>
                <Badge variant="primary" pill>99+ Unread</Badge>
              </div>
            </div>

            <div>
              <span className="text-xs font-semibold text-[#9AAFA5] block mb-2">
                Interactive Filter Chips:
              </span>
              <div className="flex flex-wrap gap-2">
                {['All Chats', 'Unread', 'Groups', 'Direct', 'Archived'].map((chip) => (
                  <Chip
                    key={chip}
                    label={chip}
                    selected={selectedChips.includes(chip)}
                    onClick={() => toggleChip(chip)}
                  />
                ))}
              </div>
            </div>

            <Divider />

            <div>
              <span className="text-xs font-semibold text-[#9AAFA5] block mb-2">
                List Items (Conversation & Contact rows):
              </span>
              <div className="space-y-2">
                <ListItem
                  leading={<Avatar name="Amina Yusuf" size="md" status="online" />}
                  title="Amina Yusuf"
                  subtitle="Ina kwana! An gama duba bayanan tsarin."
                  trailing={<Badge variant="primary" size="sm" pill>1</Badge>}
                  unread
                  onClick={() => toast.info('Opened Amina Yusuf thread')}
                />
                <ListItem
                  leading={<Avatar name="Arewa Tech Founders" size="md" isGroup />}
                  title="Arewa Tech Founders"
                  subtitle="Dr. Bello: All systems nominal for release."
                  trailing={<span className="text-[10px] font-mono text-[#677E73]">15:10</span>}
                  onClick={() => toast.info('Opened Group conversation')}
                />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 5. FEEDBACK, MODALS & TOASTS */}
      <Card>
        <CardHeader
          title="5. Feedback, Modals & Toast Notifications"
          subtitle="Modals, confirmation dialogs, bottom sheets, and global toast notifications."
        />
        <CardContent>
          <div className="space-y-4">
            <div>
              <span className="text-xs font-semibold text-[#9AAFA5] block mb-2">Toast Triggers:</span>
              <div className="flex flex-wrap gap-3">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => toast.success('Connection Established', 'PostgreSQL and Redis cluster verified.')}
                >
                  Trigger Success Toast
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => toast.error('Call Disconnected', 'ICE candidate negotiation failed.')}
                >
                  Trigger Error Toast
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => toast.warning('Low Bandwidth', 'Audio codec downgraded to Opus 16kbps.')}
                >
                  Trigger Warning Toast
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => toast.info('New Contact Joined', 'Bello Muhammad is now on ArewaLink.')}
                >
                  Trigger Info Toast
                </Button>
              </div>
            </div>

            <Divider />

            <div>
              <span className="text-xs font-semibold text-[#9AAFA5] block mb-2">Dialog Triggers:</span>
              <div className="flex flex-wrap gap-3">
                <Button size="sm" variant="primary" onClick={() => setIsDialogOpen(true)}>
                  Open Standard Dialog
                </Button>
                <Button size="sm" variant="destructive" onClick={() => setIsConfirmOpen(true)}>
                  Open Confirm Destructive Dialog
                </Button>
                <Button size="sm" variant="accent" onClick={() => setIsSheetOpen(true)}>
                  Open Bottom Sheet (Mobile Drawer)
                </Button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 6. LOADING & SKELETONS */}
      <Card>
        <CardHeader
          title="6. Loading Indicators & Shimmer Skeletons"
          subtitle="Smooth loading placeholders preventing layout shifting during data hydration."
        />
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <span className="text-xs font-semibold text-[#9AAFA5] block">
                Loading Spinners & Wave Dots:
              </span>
              <div className="flex items-center gap-6 p-4 bg-[#0F1411] rounded-xl border border-[#24322B]">
                <LoadingIndicator variant="spinner" size="md" label="Loading..." />
                <LoadingIndicator variant="dots" size="md" label="Typing..." />
                <LoadingIndicator variant="pulse" size="md" label="Syncing..." />
              </div>
            </div>

            <div className="space-y-4">
              <span className="text-xs font-semibold text-[#9AAFA5] block">
                Shimmer Skeleton Placeholders:
              </span>
              <SkeletonListItem count={2} />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 7. APPLICATION STATES */}
      <Card>
        <CardHeader
          title="7. Application States"
          subtitle="Reusable standard empty, error, offline, and permission required states."
        />
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <EmptyState
              title="No Active Calls"
              description="Initiate an audio or video call with your contacts or groups."
              action={{ label: 'Start New Call', onClick: () => toast.info('New call initiated') }}
            />
            <ErrorState
              title="Failed to Load Message History"
              message="The server encountered a temporary query timeout. Please try again."
              onRetry={() => toast.success('Retrying query...')}
            />
          </div>
        </CardContent>
      </Card>

      {/* Standard Dialog */}
      <Dialog
        isOpen={isDialogOpen}
        onClose={() => setIsDialogOpen(false)}
        title="ArewaLink Dialog Specification"
        description="Standard modal dialog supporting clean typography and accessible keyboard controls."
        footer={
          <Button variant="primary" size="sm" onClick={() => setIsDialogOpen(false)}>
            Close Specification
          </Button>
        }
      >
        <p className="text-xs text-[#9AAFA5] leading-relaxed">
          This modal adheres strictly to WCAG AA contrast standards, includes escape key dismissal, and locks body scrolling while active.
        </p>
      </Dialog>

      {/* Confirm Destructive Dialog */}
      <ConfirmDialog
        isOpen={isConfirmOpen}
        onClose={() => setIsConfirmOpen(false)}
        onConfirm={() => {
          setIsConfirmOpen(false);
          toast.success('Conversation cleared');
        }}
        title="Clear Conversation History?"
        message="Are you sure you want to delete this chat history? This action cannot be undone."
        confirmText="Yes, Delete History"
        variant="danger"
      />

      {/* Bottom Sheet */}
      <BottomSheet
        isOpen={isSheetOpen}
        onClose={() => setIsSheetOpen(false)}
        title="Quick Actions (Mobile Drawer)"
      >
        <div className="space-y-2 py-2">
          <Button
            variant="secondary"
            fullWidth
            onClick={() => {
              setIsSheetOpen(false);
              toast.info('Share Contact Triggered');
            }}
          >
            Share Contact Card
          </Button>
          <Button
            variant="secondary"
            fullWidth
            onClick={() => {
              setIsSheetOpen(false);
              toast.info('Export Chat Triggered');
            }}
          >
            Export Chat History
          </Button>
          <Button
            variant="destructive"
            fullWidth
            onClick={() => {
              setIsSheetOpen(false);
              toast.error('Block User Triggered');
            }}
          >
            Block & Report Contact
          </Button>
        </div>
      </BottomSheet>
    </div>
  );
};
