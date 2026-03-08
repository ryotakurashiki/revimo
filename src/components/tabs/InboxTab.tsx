"use client";

import { useEffect, useState } from "react";
import {
  collection,
  query,
  where,
  onSnapshot,
  getDocs,
  Timestamp,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/contexts/AuthContext";
import { useInboxBadge } from "@/contexts/InboxBadgeContext";
import { Hotel, Review } from "@/types";
import ReviewCard from "@/components/inbox/ReviewCard";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toReview(d: { id: string; data: () => any }): Review {
  return { id: d.id, ...d.data() } as Review;
}

export default function InboxTab() {
  const { user } = useAuth();
  const { setInboxBadge } = useInboxBadge();

  const [hotelsMap, setHotelsMap] = useState<Record<string, Hotel>>({});
  const [actionNeeded, setActionNeeded] = useState<Review[]>([]);
  const [pendingItems, setPendingItems] = useState<Review[]>([]);
  const [completedItems, setCompletedItems] = useState<Review[]>([]);
  const [showCompleted, setShowCompleted] = useState(false);

  useEffect(() => {
    getDocs(collection(db, "hotels")).then((snap) => {
      const map: Record<string, Hotel> = {};
      snap.docs.forEach((d) => {
        map[d.id] = { id: d.id, ...d.data() } as Hotel;
      });
      setHotelsMap(map);
    });
  }, []);

  useEffect(() => {
    if (!user) return;

    const base = collection(db, "reviews");
    const hotelFilter =
      user.role === "manager" ? [] : [where("hotelId", "==", user.hotelId)];

    const oneWeekAgo = Timestamp.fromDate(
      new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
    );

    const unsubAction = onSnapshot(
      query(base, ...hotelFilter, where("status", "in", ["approved", "rejected"])),
      (snap) => setActionNeeded(snap.docs.map(toReview)),
      (err) => console.error("[Inbox] actionNeeded:", err)
    );

    const unsubPending = onSnapshot(
      query(base, ...hotelFilter, where("status", "==", "pending")),
      (snap) => setPendingItems(snap.docs.map(toReview)),
      (err) => console.error("[Inbox] pending:", err)
    );

    const unsubCompleted = onSnapshot(
      query(
        base,
        ...hotelFilter,
        where("status", "==", "done"),
        where("managerActionAt", ">=", oneWeekAgo)
      ),
      (snap) => setCompletedItems(snap.docs.map(toReview)),
      (err) => console.error("[Inbox] completed:", err)
    );

    return () => {
      unsubAction();
      unsubPending();
      unsubCompleted();
    };
  }, [user]);

  useEffect(() => {
    const count =
      user?.role === "manager" ? pendingItems.length : actionNeeded.length;
    setInboxBadge(count);
  }, [user?.role, actionNeeded.length, pendingItems.length, setInboxBadge]);

  if (!user) return null;

  return (
    <div className="space-y-6 max-w-3xl pb-16">
      {actionNeeded.length > 0 && (
        <section>
          <div className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-lg px-4 py-2 mb-3">
            <span className="text-sm font-semibold text-red-600">
              Action Needed
            </span>
            <span className="text-xs bg-red-200 text-red-700 px-1.5 py-0.5 rounded-full font-medium">
              {actionNeeded.length}
            </span>
          </div>
          <div className="space-y-3">
            {actionNeeded.map((review) => (
              <ReviewCard
                key={review.id}
                review={review}
                hotelName={hotelsMap[review.hotelId]?.nameEn ?? review.hotelId}
                user={user}
              />
            ))}
          </div>
        </section>
      )}

      {pendingItems.length > 0 && (
        <section>
          <div className="flex items-center gap-2 bg-yellow-50 border border-yellow-200 rounded-lg px-4 py-2 mb-3">
            <span className="text-sm font-semibold text-yellow-700">
              Pending Approval
            </span>
            <span className="text-xs bg-yellow-200 text-yellow-800 px-1.5 py-0.5 rounded-full font-medium">
              {pendingItems.length}
            </span>
          </div>
          <div className="space-y-3">
            {pendingItems.map((review) => (
              <ReviewCard
                key={review.id}
                review={review}
                hotelName={hotelsMap[review.hotelId]?.nameEn ?? review.hotelId}
                user={user}
              />
            ))}
          </div>
        </section>
      )}

      {actionNeeded.length === 0 && pendingItems.length === 0 && (
        <div className="text-center py-16 text-sm text-gray-400">
          No pending items
        </div>
      )}

      {completedItems.length > 0 && (
        <section>
          <button
            onClick={() => setShowCompleted((v) => !v)}
            className="text-sm text-gray-500 hover:text-gray-800 transition-colors"
          >
            {showCompleted
              ? "Hide completed"
              : `Show completed (${completedItems.length})`}
          </button>
          {showCompleted && (
            <div className="space-y-3 mt-3">
              {completedItems.map((review) => (
                <ReviewCard
                  key={review.id}
                  review={review}
                  hotelName={
                    hotelsMap[review.hotelId]?.nameEn ?? review.hotelId
                  }
                  user={user}
                />
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
