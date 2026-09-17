import React, { useEffect, useState } from 'react';
import { MessageSquare, Search, Users, X } from 'lucide-react';
import { BrowserSearchController as SearchController } from '../../../../src/lib/browserApi.ts';
import { GlobalSearchResponse, GlobalSearchResult } from '../../../../packages/shared-types/src/index.ts';

interface GlobalSearchViewProps {
    query: string;
    authHeader?: string;
    onClear: () => void;
    onSelect: (result: GlobalSearchResult) => void;
}

export const GlobalSearchView: React.FC<GlobalSearchViewProps> = ({ query, authHeader, onClear, onSelect }) => {
    const [response, setResponse] = useState<GlobalSearchResponse | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const controller = new SearchController();

    useEffect(() => {
        let cancelled = false;
        const normalized = query.trim();
        if (normalized.length < 2 || !authHeader) {
            setResponse(null);
            setError(null);
            setLoading(false);
            return;
        }

        setLoading(true);
        const timer = window.setTimeout(async () => {
            const result = await controller.search(authHeader, normalized, 'all', 20, 0);
            if (cancelled) return;
            setLoading(false);
            if (result.success) {
                setResponse(result.data);
                setError(null);
            } else {
                setResponse(null);
                setError(result.error.message);
            }
        }, 250);

        return () => {
            cancelled = true;
            window.clearTimeout(timer);
        };
    }, [query, authHeader]);

    if (query.trim().length < 2) return null;

    return (
        <section role="region" className="absolute left-1/2 top-12 z-50 w-[min(560px,calc(100vw-2rem))] -translate-x-1/2 overflow-hidden rounded-xl border border-[#24322B] bg-[#161E1A] shadow-2xl" aria-label="Global search results">
            <div className="flex items-center justify-between border-b border-[#24322B] px-3 py-2 text-[11px] text-[#9AAFA5]">
                <span className="flex items-center gap-2"><Search className="h-3.5 w-3.5 text-[#D4AF37]" />Global Search</span>
                <button type="button" onClick={onClear} aria-label="Clear search" className="rounded p-1 text-[#9AAFA5] hover:text-white"><X className="h-3.5 w-3.5" /></button>
            </div>
            {loading && <div className="px-4 py-5 text-center text-xs text-[#9AAFA5]">Searching accessible people, chats, and messages...</div>}
            {!loading && error && <div className="px-4 py-5 text-center text-xs text-[#EF4444]">{error}</div>}
            {!loading && !error && response && response.results.length === 0 && <div className="px-4 py-5 text-center text-xs text-[#9AAFA5]">No accessible results found.</div>}
            {!loading && !error && response && response.results.length > 0 && (
                <div className="max-h-96 overflow-y-auto p-2">
                    {response.results.map((result, index) => <SearchResultRow key={`${result.kind}-${index}`} result={result} onSelect={onSelect} />)}
                </div>
            )}
        </section>
    );
};

const SearchResultRow: React.FC<{ result: GlobalSearchResult; onSelect: (result: GlobalSearchResult) => void }> = ({ result, onSelect }) => {
    const isUser = result.kind === 'user';
    const isMessage = result.kind === 'message';
    let title: string;
    let subtitle: string;
    if (result.kind === 'user') { title = result.user.fullName; subtitle = `@${result.user.handle}`; }
    else if (result.kind === 'message') { title = result.conversation.title; subtitle = result.message.content; }
    else if (result.kind === 'conversation' || result.kind === 'group') { title = result.conversation.title; subtitle = result.conversation.description || 'Accessible conversation'; }
    else if (result.kind === 'channel') { title = result.channel.name; subtitle = result.channel.description || 'Accessible channel'; }
    else if (result.kind === 'community') { title = result.community.name; subtitle = result.community.description || 'Accessible community'; }
    const Icon = isUser ? Users : MessageSquare;

    return (
        <button type="button" onClick={() => onSelect(result)} className="flex w-full items-start gap-3 rounded-lg px-3 py-2 text-left hover:bg-[#0F5A38]/40">
            <span className="mt-0.5 rounded-full bg-[#0F5A38] p-2 text-[#D4AF37]"><Icon className="h-3.5 w-3.5" /></span>
            <span className="min-w-0 flex-1"><span className="block truncate text-xs font-semibold text-white">{title}</span><span className="block truncate text-[11px] text-[#9AAFA5]">{subtitle}</span></span>
            <span className="text-[9px] uppercase text-[#677E73]">{result.kind}</span>
        </button>
    );
};
