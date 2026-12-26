'use client';

import { createContext, useContext, useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

type FeedFiltersContextType = {
  tlds: Set<string>;
  editors: Set<string>;
  selectedThread: number | null; // filter to show only this thread and its replies
  toggleTld: (domain: string) => void;
  clearAllTlds: () => void;
  toggleEditor: (username: string) => void;
  toggleThread: (threadId: number) => void;
  clearThread: () => void;
};

const FeedFiltersContext = createContext<FeedFiltersContextType>({
  tlds: new Set(),
  editors: new Set(),
  selectedThread: null,
  toggleTld: () => {},
  clearAllTlds: () => {},
  toggleEditor: () => {},
  toggleThread: () => {},
  clearThread: () => {},
});

function FeedFiltersProviderInner({ children }: { children: React.ReactNode }) {
  const [tlds, setTlds] = useState<Set<string>>(new Set());
  const [editors, setEditors] = useState<Set<string>>(new Set());
  const [selectedThread, setSelectedThread] = useState<number | null>(null);
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const tldsParam = searchParams.get('tlds');
    if (tldsParam) {
      setTlds(new Set(tldsParam.split(',')));
    }
    const eParam = searchParams.get('editors');
    if (eParam) setEditors(new Set(eParam.split(',')));
    const threadParam = searchParams.get('thread');
    if (threadParam) setSelectedThread(parseInt(threadParam, 10));
    else setSelectedThread(null);
  }, [searchParams]);

  const toggleTld = (domain: string) => {
    const newTlds = new Set(tlds);
    if (newTlds.has(domain)) {
      newTlds.delete(domain);
    } else {
      newTlds.add(domain);
    }
    setTlds(newTlds);

    // Update URL
    const params = new URLSearchParams(searchParams.toString());
    if (newTlds.size > 0) {
      params.set('tlds', Array.from(newTlds).join(','));
    } else {
      params.delete('tlds');
    }
    router.replace(`?${params.toString()}`, { scroll: false });
  };

  const clearAllTlds = () => {
    setTlds(new Set());
    const params = new URLSearchParams(searchParams.toString());
    params.delete('tlds');
    router.replace(`?${params.toString()}`, { scroll: false });
  };

  const toggleEditor = (username: string) => {
    const next = new Set(editors);
    if (next.has(username)) next.delete(username); else next.add(username);
    setEditors(next);

    const params = new URLSearchParams(searchParams.toString());
    if (next.size > 0) params.set('editors', Array.from(next).join(','));
    else params.delete('editors');
    router.replace(`?${params.toString()}`, { scroll: false });
  };

  // Toggle thread filter - clicking same thread again clears it
  const toggleThread = (threadId: number) => {
    const newThread = selectedThread === threadId ? null : threadId;
    setSelectedThread(newThread);

    const params = new URLSearchParams(searchParams.toString());
    if (newThread !== null) {
      params.set('thread', newThread.toString());
    } else {
      params.delete('thread');
    }
    router.replace(`?${params.toString()}`, { scroll: false });
  };

  const clearThread = () => {
    setSelectedThread(null);
    const params = new URLSearchParams(searchParams.toString());
    params.delete('thread');
    router.replace(`?${params.toString()}`, { scroll: false });
  };

  return (
    <FeedFiltersContext.Provider value={{ 
      tlds, editors, selectedThread,
      toggleTld, clearAllTlds, toggleEditor, toggleThread, clearThread
    }}>
      {children}
    </FeedFiltersContext.Provider>
  );
}

export function FeedFiltersProvider({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={
      <FeedFiltersContext.Provider value={{
        tlds: new Set(),
        editors: new Set(),
        selectedThread: null,
        toggleTld: () => {},
        clearAllTlds: () => {},
        toggleEditor: () => {},
        toggleThread: () => {},
        clearThread: () => {},
      }}>
        {children}
      </FeedFiltersContext.Provider>
    }>
      <FeedFiltersProviderInner>{children}</FeedFiltersProviderInner>
    </Suspense>
  );
}

export function useFeedFilters() {
  const context = useContext(FeedFiltersContext);
  if (!context) {
    throw new Error('useFeedFilters must be used within a FeedFiltersProvider');
  }
  return context;
}
