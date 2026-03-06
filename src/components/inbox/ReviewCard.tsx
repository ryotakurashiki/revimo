"use client";

import { useEffect, useRef, useState } from "react";
import { doc, updateDoc, serverTimestamp, Timestamp } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { Review, User } from "@/types";
import toast from "react-hot-toast";

interface ReviewCardProps {
  review: Review;
  hotelName: string;
  user: User;
}

function RatingBadge({ rating }: { rating: number }) {
  const color =
    rating >= 8.1
      ? "bg-green-100 text-green-800"
      : rating >= 7.1
      ? "bg-yellow-100 text-yellow-800"
      : "bg-red-100 text-red-800";
  return (
    <span className={`px-2 py-0.5 rounded text-xs font-semibold ${color}`}>
      {rating.toFixed(1)}
    </span>
  );
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    pending: "bg-yellow-100 text-yellow-800",
    approved: "bg-green-100 text-green-800",
    rejected: "bg-red-100 text-red-800",
    done: "bg-gray-100 text-gray-500",
  };
  return (
    <span
      className={`px-2 py-0.5 rounded text-xs font-medium capitalize ${
        styles[status] ?? "bg-gray-100 text-gray-500"
      }`}
    >
      {status}
    </span>
  );
}

function formatDate(ts: Timestamp): string {
  return ts.toDate().toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export default function ReviewCard({ review, hotelName, user }: ReviewCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [finalReply, setFinalReply] = useState(review.staffReply ?? "");
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const longPressRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setFinalReply(review.staffReply ?? "");
  }, [review.staffReply]);

  const reviewDocRef = doc(db, "hotels", review.hotelId, "reviews", review.id);

  const handlePointerDown = () => {
    longPressRef.current = false;
    timerRef.current = setTimeout(() => {
      longPressRef.current = true;
    }, 300);
  };

  const handlePointerUp = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  };

  const handleCardClick = () => {
    if (longPressRef.current) return;
    setExpanded((v) => !v);
  };

  const handleApprove = async () => {
    setLoading(true);
    try {
      await updateDoc(reviewDocRef, {
        status: "approved",
        approvalResult: "approved",
        managerId: user.uid,
        managerActionAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      toast.success("Approved.");
    } catch {
      toast.error("Failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleReject = async () => {
    if (!rejectionReason.trim()) return;
    setLoading(true);
    try {
      await updateDoc(reviewDocRef, {
        status: "rejected",
        approvalResult: "rejected",
        managerId: user.uid,
        managerActionAt: serverTimestamp(),
        managerFeedback: rejectionReason.trim(),
        updatedAt: serverTimestamp(),
      });
      toast.success("Rejected.");
      setRejectionReason("");
    } catch {
      toast.error("Failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleMarkDone = async () => {
    setLoading(true);
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const updateData: Record<string, any> = {
        status: "done",
        doneAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (review.status === "rejected") {
        updateData.finalReply = finalReply;
      }
      await updateDoc(reviewDocRef, updateData);
      toast.success("Marked as done.");
    } catch {
      toast.error("Failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleCopyReply = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (review.staffReply) {
      navigator.clipboard.writeText(review.staffReply);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const displayText = showOriginal
    ? review.reviewText
    : review.reviewTextEn ?? review.reviewText;

  const hasExpandedActions =
    (user.role === "manager" && review.status === "pending") ||
    review.status === "approved" ||
    review.status === "rejected";

  return (
    <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
      {/* Card body — clickable to expand */}
      <div
        className={`p-4 ${hasExpandedActions ? "cursor-pointer" : ""}`}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onClick={hasExpandedActions ? handleCardClick : undefined}
      >
        {/* Tags row */}
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <span className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded text-xs font-medium">
            {hotelName}
          </span>
          <span className="px-2 py-0.5 bg-gray-100 text-gray-600 rounded text-xs">
            {review.ota}
          </span>
          {review.rating !== undefined && !review.isInhouse && (
            <RatingBadge rating={review.rating} />
          )}
          {review.isInhouse && (
            <span className="px-2 py-0.5 bg-purple-50 text-purple-600 rounded text-xs">
              Inhouse
            </span>
          )}
          {review.nationality && (
            <span className="text-xs text-gray-500">{review.nationality}</span>
          )}
          {review.guestName && (
            <span className="text-xs text-gray-500">@{review.guestName}</span>
          )}
          <StatusBadge status={review.status} />
          {review.reviewDate && (
            <span className="text-xs text-gray-400 ml-auto">
              {formatDate(review.reviewDate)}
            </span>
          )}
        </div>

        {/* Review text */}
        <p
          className={`text-sm text-gray-700 mb-1 whitespace-pre-wrap ${
            expanded ? "" : "line-clamp-3"
          }`}
        >
          {displayText}
        </p>
        <button
          className="text-xs text-blue-500 hover:underline"
          onClick={(e) => {
            e.stopPropagation();
            setShowOriginal((v) => !v);
          }}
        >
          {showOriginal ? "Show translated" : "Show original"}
        </button>

        {/* Reply section — separated from review text with stronger border */}
        {review.staffReply && (
          <div className="mt-3 border-t-2 border-gray-200">
            <div className="bg-gray-50 rounded-b-lg px-3 py-3 space-y-3">
              {/* Final reply (done + rejected) — shown first */}
              {review.status === "done" &&
                review.approvalResult === "rejected" &&
                review.finalReply && (
                  <div>
                    <p className="text-xs text-gray-400 mb-1">Final reply</p>
                    <p className="text-sm text-gray-700 whitespace-pre-wrap">
                      {review.finalReply}
                    </p>
                  </div>
                )}

              {/* Staff / Original reply */}
              <div className={
                review.status === "done" && review.approvalResult === "rejected" && review.finalReply
                  ? "pt-3 border-t border-gray-200"
                  : ""
              }>
                <p className="text-xs text-gray-400 mb-1">
                  {review.status === "done" && review.approvalResult === "approved"
                    ? "Final reply"
                    : review.status === "done" && review.approvalResult === "rejected" && review.finalReply
                    ? "Original reply"
                    : "Staff reply"}{" "}
                  <span className="text-gray-400">({review.staffName})</span>
                </p>
                <p className="text-sm text-gray-700 whitespace-pre-wrap">
                  {review.staffReply}
                </p>
              </div>

              {/* Copy reply (approved only) */}
              {review.status === "approved" && (
                <div>
                  <button
                    onClick={handleCopyReply}
                    className={`text-xs px-3 py-1 border rounded-lg transition-colors ${
                      copied
                        ? "border-green-400 text-green-600"
                        : "border-gray-300 text-gray-600 hover:bg-white"
                    }`}
                  >
                    {copied ? "Copied!" : "Copy reply"}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Manager feedback (rejected) */}
        {review.managerFeedback && (
          <div className="mt-3 pt-3 border-t border-gray-100">
            <p className="text-xs font-medium text-red-500 mb-1">
              Manager feedback
            </p>
            <p className="text-sm text-red-700">{review.managerFeedback}</p>
          </div>
        )}
      </div>

      {/* Expanded actions */}
      {expanded && hasExpandedActions && (
        <div
          className="px-4 pb-4 pt-3 border-t border-gray-100 space-y-3"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Manager: pending → approve or reject */}
          {user.role === "manager" && review.status === "pending" && (
            <>
              <textarea
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                rows={6}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                placeholder="Rejection reason (required to reject)..."
              />
              <div className="flex gap-2">
                <button
                  onClick={handleApprove}
                  disabled={loading}
                  className="flex-1 py-2 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-40 transition-colors"
                >
                  Approve
                </button>
                <button
                  onClick={handleReject}
                  disabled={loading || !rejectionReason.trim()}
                  className="flex-1 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-40 transition-colors"
                >
                  Reject
                </button>
              </div>
            </>
          )}

          {/* Any: approved → mark as done */}
          {review.status === "approved" && (
            <>
              <p className="text-sm text-gray-500">
                Post the reply on the platform, then mark as done.
              </p>
              <button
                onClick={handleMarkDone}
                disabled={loading}
                className="w-full py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-40 transition-colors"
              >
                Mark as Done
              </button>
            </>
          )}

          {/* Any: rejected → edit final reply + mark as done */}
          {review.status === "rejected" && (
            <>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Final Reply
                </label>
                <textarea
                  value={finalReply}
                  onChange={(e) => setFinalReply(e.target.value)}
                  rows={10}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                />
              </div>
              <button
                onClick={handleMarkDone}
                disabled={loading}
                className="w-full py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-40 transition-colors"
              >
                Mark as Done
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
