import React, { useEffect, useState } from 'react';
import { Bell, BellOff, Radio, Send } from 'lucide-react';
import { BrowserChannelsController as ChannelsController } from '../../../../src/lib/browserApi.ts';
import { BroadcastChannel, ChannelPublication } from '../../../../packages/shared-types/src/index.ts';
import { useAuth } from '../../../../src/context/AuthContext.tsx';
import { Avatar, EmptyState } from '../../../../packages/design-system/src/index.ts';

export const WebChannelsView: React.FC = () => {
  const { tokens, user } = useAuth();
  const [channels, setChannels] = useState<BroadcastChannel[]>([]);
  const [selected, setSelected] = useState<BroadcastChannel | null>(null);
  const [publications, setPublications] = useState<ChannelPublication[]>([]);
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(true);
  const controller = new ChannelsController();
  const authHeader = tokens?.accessToken ? `Bearer ${tokens.accessToken}` : undefined;

  const loadChannels = async () => {
    if (!authHeader) return;
    setLoading(true);
    const result = await controller.list(authHeader, { limit: 20, offset: 0 });
    if (result.success && result.data) setChannels(result.data.channels);
    setLoading(false);
  };

  useEffect(() => { void loadChannels(); }, [authHeader]);

  const openChannel = async (channel: BroadcastChannel) => {
    if (!authHeader) return;
    let current = channel;
    if (!channel.isSubscribed && channel.ownerId !== user?.id) {
      const subscribed = await controller.subscribe(authHeader, channel.id);
      if (subscribed.success && subscribed.data) current = { ...channel, isSubscribed: true };
    }
    const result = await controller.publications(authHeader, current.id, { limit: 20 });
    if (result.success && result.data) setPublications(result.data.publications);
    setSelected(current);
  };

  const publish = async () => {
    if (!authHeader || !selected || selected.ownerId !== user?.id || !content.trim()) return;
    const result = await controller.publish(authHeader, selected.id, { content: content.trim() });
    if (result.success && result.data) setPublications((items) => [result.data, ...items]);
    setContent('');
  };

  if (!authHeader) return <EmptyState title="Sign in to view channels" description="Channel discovery requires an authenticated account." />;
  if (loading) return <div className="py-12 text-center text-sm text-[#9AAFA5]">Loading channels...</div>;
  if (!channels.length) return <EmptyState title="No broadcast channels yet" description="Public broadcast channels will appear here." />;

  return (
    <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
      <section className="rounded-xl border border-[#24322B] bg-[#161E1A] p-3">
        <div className="mb-3 flex items-center gap-2 text-sm font-bold text-white"><Radio className="h-4 w-4 text-[#D4AF37]" />Broadcast Channels</div>
        <div className="space-y-1">
          {channels.map((channel) => <button key={channel.id} onClick={() => void openChannel(channel)} className={`flex w-full items-center gap-3 rounded-lg p-2 text-left ${selected?.id === channel.id ? 'bg-[#0F5A38]' : 'hover:bg-[#0F5A38]/40'}`}>
            <Avatar name={channel.name} size="sm" />
            <span className="min-w-0 flex-1"><span className="block truncate text-xs font-semibold text-white">{channel.name}</span><span className="block text-[10px] text-[#9AAFA5]">{channel.subscriberCount} subscribers</span></span>
            {channel.isSubscribed ? <Bell className="h-3.5 w-3.5 text-[#D4AF37]" /> : <BellOff className="h-3.5 w-3.5 text-[#677E73]" />}
          </button>)}
        </div>
      </section>
      <section className="min-h-[360px] rounded-xl border border-[#24322B] bg-[#161E1A] p-4">
        {!selected ? <div className="flex h-full items-center justify-center text-sm text-[#9AAFA5]">Select a channel to view publications.</div> : <>
          <div className="mb-4 border-b border-[#24322B] pb-3"><h2 className="text-base font-bold text-white">{selected.name}</h2><p className="text-xs text-[#9AAFA5]">{selected.description || 'Broadcast updates from the channel owner.'}</p></div>
          <div className="space-y-3">{publications.map((publication) => <article key={publication.id} className="rounded-lg border border-[#24322B] bg-[#0F1411] p-3"><p className="text-sm text-[#F0F4F2]">{publication.content}</p><time className="mt-2 block text-[10px] text-[#677E73]">{new Date(publication.publishedAt).toLocaleString()}</time></article>)}</div>
          {selected.ownerId === user?.id && <div className="mt-4 flex gap-2"><input value={content} onChange={(event) => setContent(event.target.value)} placeholder="Publish to your channel" className="min-w-0 flex-1 rounded-lg border border-[#24322B] bg-[#0F1411] px-3 text-sm text-white" /><button onClick={() => void publish()} className="rounded-lg bg-[#0F5A38] px-3 text-white" aria-label="Publish"><Send className="h-4 w-4" /></button></div>}
        </>}
      </section>
    </div>
  );
};
