"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { useAuth } from "@/contexts/AuthContext";
import GenerateTab from "@/components/tabs/GenerateTab";

type Tab = "generate" | "inbox" | "statistics" | "settings";

const TABS: { id: Tab; label: string }[] = [
  { id: "generate", label: "Generate Reply" },
  { id: "inbox", label: "Inbox" },
  { id: "statistics", label: "Statistics" },
  { id: "settings", label: "Settings" },
];

export default function Home() {
  const { firebaseUser, user, loading } = useAuth();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<Tab>("generate");

  useEffect(() => {
    if (!loading && !firebaseUser) {
      router.replace("/login");
    }
  }, [firebaseUser, loading, router]);

  if (loading || !firebaseUser) return null;

  const handleSignOut = async () => {
    await signOut(auth);
    router.replace("/login");
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-6">
          <div className="flex items-center justify-between h-14">
            {/* Logo + Tabs */}
            <div className="flex items-center gap-8">
              <span className="text-base font-bold text-gray-900">
                ReplyAI
              </span>
              <nav className="flex items-center gap-1">
                {TABS.map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                      activeTab === tab.id
                        ? "bg-blue-50 text-blue-700"
                        : "text-gray-500 hover:text-gray-800 hover:bg-gray-100"
                    }`}
                  >
                    {tab.label}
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
          <div className="text-sm text-gray-400">Inbox — coming soon</div>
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
