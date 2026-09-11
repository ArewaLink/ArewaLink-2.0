import React, { useEffect, useState } from 'react';
import { UsersRound } from 'lucide-react';
import { BrowserCommunitiesController as CommunitiesController } from '../../../../src/lib/browserApi.ts';
import { Community } from '../../../../packages/shared-types/src/index.ts';
import { useAuth } from '../../../../src/context/AuthContext.tsx';
import { EmptyState } from '../../../../packages/design-system/src/index.ts';

export const WebCommunitiesView: React.FC = () => {
    const { tokens } = useAuth();
    const [communities, setCommunities] = useState<Community[]>([]);
    const [loading, setLoading] = useState(true);
    const controller = new CommunitiesController();
    const authHeader = tokens?.accessToken ? `Bearer ${tokens.accessToken}` : undefined;

    useEffect(() => {
        if (!authHeader) { setLoading(false); return; }
        controller.discover(authHeader, { limit: 20, offset: 0 }).then((result) => {
            if (result.success && result.data) setCommunities(result.data.communities);
            setLoading(false);
        }).catch(() => setLoading(false));
    }, [authHeader]);

    if (!authHeader) return <EmptyState title="Sign in to discover communities" description="Community discovery requires an authenticated account." />;
    if (loading) return <div className="py-12 text-center text-sm text-[#9AAFA5]">Loading communities...</div>;
    if (!communities.length) return <EmptyState title="No public communities yet" description="Public communities will appear here when available." />;
    return <div className="grid gap-3 md:grid-cols-2">{communities.map((community) => <article key={community.id} className="rounded-xl border border-[#24322B] bg-[#161E1A] p-4"><div className="flex items-center gap-3"><UsersRound className="h-5 w-5 text-[#D4AF37]" /><div><h2 className="text-sm font-bold text-white">{community.name}</h2><p className="text-xs text-[#9AAFA5]">{community.memberCount} members · {community.groupCount} groups</p></div></div><p className="mt-3 text-xs text-[#9AAFA5]">{community.description || 'Federated groups under one community container.'}</p></article>)}</div>;
};
