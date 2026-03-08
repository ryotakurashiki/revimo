"use client";

import { createContext, useContext, useState } from "react";

type InboxBadgeContextType = {
  inboxBadge: number;
  setInboxBadge: (count: number) => void;
};

const InboxBadgeContext = createContext<InboxBadgeContextType>({
  inboxBadge: 0,
  setInboxBadge: () => {},
});

export function InboxBadgeProvider({ children }: { children: React.ReactNode }) {
  const [inboxBadge, setInboxBadge] = useState(0);
  return (
    <InboxBadgeContext.Provider value={{ inboxBadge, setInboxBadge }}>
      {children}
    </InboxBadgeContext.Provider>
  );
}

export function useInboxBadge() {
  return useContext(InboxBadgeContext);
}
