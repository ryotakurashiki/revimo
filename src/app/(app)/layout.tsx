"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { signOut } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { useAuth } from "@/contexts/AuthContext";
import { InboxBadgeProvider, useInboxBadge } from "@/contexts/InboxBadgeContext";

const NAV_ITEMS = [
  { href: "/inbox", label: "Inbox" },
  { href: "/generate", label: "Generate Reply" },
  { href: "/statistics", label: "Statistics" },
  { href: "/settings", label: "Settings" },
];

function AppShell({ children }: { children: React.ReactNode }) {
  const { firebaseUser, user, loading } = useAuth();
  const { inboxBadge } = useInboxBadge();
  const router = useRouter();
  const pathname = usePathname();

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
      <header className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-6">
          <div className="flex items-center justify-between h-14">
            <div className="flex items-center gap-8">
              <span className="text-base font-bold text-gray-900">Revimo</span>
              <nav className="flex items-center gap-1">
                {NAV_ITEMS.map((item) => {
                  const isActive = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                        isActive
                          ? "bg-blue-50 text-blue-700"
                          : "text-gray-500 hover:text-gray-800 hover:bg-gray-100"
                      }`}
                    >
                      {item.label}
                      {item.href === "/inbox" && inboxBadge > 0 && (
                        <span className="bg-red-500 text-white text-xs font-semibold px-1.5 py-0.5 rounded-full leading-none">
                          {inboxBadge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </nav>
            </div>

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

      <main className="max-w-7xl mx-auto px-6 py-6">{children}</main>
    </div>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <InboxBadgeProvider>
      <AppShell>{children}</AppShell>
    </InboxBadgeProvider>
  );
}
