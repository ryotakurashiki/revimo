"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { useAuth } from "@/contexts/AuthContext";
import GenerateTab from "@/components/tabs/GenerateTab";
import InboxTab from "@/components/tabs/InboxTab";

type Tab = "generate" | "inbox" | "statistics" | "settings";

export default function Home() {
  const { firebaseUser, user, loading } = useAuth();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<Tab>("generate");
  const [inboxBadge, setInboxBadge] = useState(0);

  useEffect(() => {
    if (!loading && !firebaseUser) {
      router.replace("/login");
    }
  }, [firebaseUser, loading, router]);

  const handleBadgeCount = useCallback((count: number) => {
    setInboxBadge(count);
  }, []);

  if (loading || !firebaseUser) return null;

  const handleSignOut = async () => {
    await signOut(auth);
    router.replace("/login");
  };

  const tabs: { id: Tab; label: string; badge?: number }[] = [
    { id: "generate", label: "Generate Reply" },
    { id: "inbox", label: "Inbox", badge: inboxBadge },
    { id: "statistics", label: "Statistics" },
    { id: "settings", label: "Settings" },
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-6">
          <div className="flex items-center justify-between h-14">
            {/* Logo + Tabs */}
            <div className="flex items-center gap-8">
              <span className="text-base font-bold text-gray-900">ReplyAI</span>
              <nav className="flex items-center gap-1">
                {tabs.map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                      activeTab === tab.id
                        ? "bg-blue-50 text-blue-700"
                        : "text-gray-500 hover:text-gray-800 hover:bg-gray-100"
                    }`}
                  >
                    {tab.label}
                    {tab.badge != null && tab.badge > 0 && (
                      <span className="bg-red-500 text-white text-xs font-semibold px-1.5 py-0.5 rounded-full leading-none">
                        {tab.badge}
                      </span>
                    )}
                  </button>
                ))}
              </nav>
            </div>

            {/* User info + sign out */}
            <div className="flex items-center gap-3">
              {user && (
                <span className="text-sm text-gray-500">
                  {user.displayName}
                  <span className="ml-1.5 text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full capitalize">
                    {user.role}
                  </span>
                </span>
              )}
              <button
                onClick={handleSignOut}
                className="text-sm text-gray-400 hover:text-gray-700 transition-colors"
              >
                Sign out
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Content */}
      <main className="max-w-7xl mx-auto px-6 py-6">
        {activeTab === "generate" && <GenerateTab />}
        {activeTab === "inbox" && (
          <InboxTab onBadgeCount={handleBadgeCount} />
        )}
        {activeTab === "statistics" && (
          <div className="text-sm text-gray-400">Statistics — coming soon</div>
        )}
        {activeTab === "settings" && (
          <div className="text-sm text-gray-400">Settings — coming soon</div>
        )}
      </main>
    </div>
  );
}
