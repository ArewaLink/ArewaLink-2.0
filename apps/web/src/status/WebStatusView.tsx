import React, { useMemo, useState } from 'react';
import { Check, Eye, Lock, Search } from 'lucide-react';
import { StatusController } from '../../../api/src/modules/status/status.controller.ts';
import { ContactsService } from '../../../api/src/modules/contacts/contacts.service.ts';
import { AuthStore } from '../../../api/src/modules/auth/auth.store.ts';
import { StatusType, StatusVisibility } from '../../../../packages/shared-types/src/index.ts';

type WebStatusViewProps = { authHeader?: string; currentUserId: string };

export const WebStatusView: React.FC<WebStatusViewProps> = ({ authHeader, currentUserId }) => {
  const [content, setContent] = useState('');
  const [visibility, setVisibility] = useState<StatusVisibility>(StatusVisibility.MY_CONNECTIONS);
  const [query, setQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);

  const results = useMemo(() => {
    if (!query.trim()) return [];
    return new ContactsService(AuthStore.getInstance()).searchUsers(currentUserId, query, 8).users;
  }, [currentUserId, query]);

  const selectedCount = selectedIds.length;
  const toggleSelected = (userId: string) => setSelectedIds((current) => current.includes(userId) ? current.filter((id) => id !== userId) : [...current, userId]);

  const publish = async () => {
    setFeedback(null);
    if (!authHeader) {
      setFeedback('Sign in to publish a status.');
      return;
    }
    if (!content.trim()) {
      setFeedback('Write something before publishing.');
      return;
    }
    const result = await new StatusController().createStatus(authHeader, {
      type: StatusType.TEXT,
      content: content.trim(),
      visibility,
      allowedUserIds: visibility === StatusVisibility.CUSTOM ? selectedIds : undefined,
    });
    if (!result.success) {
      setFeedback(result.error.message);
      return;
    }
    setContent('');
    setSelectedIds([]);
    setQuery('');
    setFeedback('Status published for 24 hours.');
  };

  return (
    <section className="max-w-3xl space-y-5">
      <div className="rounded-2xl border border-[#24322B] bg-[#161E1A] p-5">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-[#0F5A38] flex items-center justify-center text-[#D4AF37]"><Eye className="w-5 h-5" /></div>
          <div><h2 className="text-base font-bold text-white">Share a status</h2><p className="text-xs text-[#9AAFA5]">Your audience is fixed when this status is published.</p></div>
        </div>
        <textarea value={content} onChange={(event) => setContent(event.target.value)} maxLength={700} rows={5} placeholder="Share an update..." className="w-full resize-none rounded-xl border border-[#2C4035] bg-[#0F1411] p-3 text-sm text-white outline-none focus:border-[#D4AF37]" />
        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          {[StatusVisibility.MY_CONNECTIONS, StatusVisibility.EVERYONE, StatusVisibility.CUSTOM].map((mode) => (
            <button key={mode} type="button" onClick={() => setVisibility(mode)} className={`rounded-xl border px-3 py-3 text-left text-xs transition-colors ${visibility === mode ? 'border-[#D4AF37] bg-[#0F5A38]/40 text-white' : 'border-[#2C4035] text-[#9AAFA5] hover:border-[#677E73]'}`}>
              <span className="flex items-center gap-2 font-semibold"><Lock className="w-3.5 h-3.5" />{mode === StatusVisibility.MY_CONNECTIONS ? 'Contacts' : mode === StatusVisibility.EVERYONE ? 'Public' : 'Custom'}</span>
              <span className="mt-1 block text-[11px] text-[#9AAFA5]">{mode === StatusVisibility.MY_CONNECTIONS ? 'Accepted contacts' : mode === StatusVisibility.EVERYONE ? 'Anyone not blocked' : 'Selected accounts'}</span>
            </button>
          ))}
        </div>
        {visibility === StatusVisibility.CUSTOM && (
          <div className="mt-4 rounded-xl border border-[#2C4035] p-3">
            <div className="relative"><Search className="absolute left-3 top-2.5 h-4 w-4 text-[#677E73]" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search accepted contacts" className="w-full rounded-lg border border-[#2C4035] bg-[#0F1411] py-2 pl-9 pr-3 text-xs text-white outline-none" /></div>
            <div className="mt-2 space-y-1">{results.map((user) => <button key={user.userId} type="button" onClick={() => toggleSelected(user.userId)} className="flex w-full items-center justify-between rounded-lg px-2 py-2 text-left text-xs text-[#D2E8DD] hover:bg-[#1E2823]"><span>{user.fullName} <span className="text-[#677E73]">@{user.handle}</span></span>{selectedIds.includes(user.userId) && <Check className="h-4 w-4 text-[#D4AF37]" />}</button>)}</div>
            <p className="mt-2 text-[11px] text-[#9AAFA5]">{selectedCount} selected. The server validates contact and block rules.</p>
          </div>
        )}
        <div className="mt-4 flex items-center justify-between gap-3"><span className="text-xs text-[#9AAFA5]">{feedback || 'Audience details stay private.'}</span><button type="button" onClick={publish} className="rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#0F1411] hover:bg-[#E7C85B]">Publish</button></div>
      </div>
    </section>
  );
};
