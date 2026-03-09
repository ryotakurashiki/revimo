"use client";

import { useState, useEffect } from "react";
import {
  collection,
  getDocs,
  addDoc,
  query,
  where,
  serverTimestamp,
  Timestamp,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/contexts/AuthContext";
import { Hotel, OTA } from "@/types";

interface RevimoInput {
  ota: string;
  reviewText: string | null;
  rating: number | null;
  guestName: string | null;
  nationality: string | null;
  roomType: string | null;
  nights: number | null;
  reviewDate: string | null; // YYYY-MM-DD
}
import toast from "react-hot-toast";

const OTA_OPTIONS: OTA[] = [
  "Booking.com",
  "Agoda",
  "Expedia",
  "Trip.com",
  "Google Map",
  "Other",
];

/**
 * Chrome拡張機能（revimo-extension）との連携:
 * 拡張機能のcontent scriptはデータを sessionStorage と "revimo:input" カスタムイベントの
 * 両方で送ってくる。Reactのマウントが間に合わずイベントを取り逃した場合でも
 * sessionStorage から読み取れるようにフォールバックしている。
 */
const EXTENSION_SESSION_KEY = "revimoInput";

function subscribeExtensionInput({ onLoad }: { onLoad: (input: RevimoInput) => void }) {
  // マウント時にsessionStorageを確認（イベントより先にマウントが間に合わなかった場合）
  const stored = sessionStorage.getItem(EXTENSION_SESSION_KEY);
  if (stored) {
    sessionStorage.removeItem(EXTENSION_SESSION_KEY);
    onLoad(JSON.parse(stored));
    return () => {};
  }

  // sessionStorageになければカスタムイベントを待つ
  const handler = (e: Event) => {
    const input = (e as CustomEvent<RevimoInput>).detail;
    if (!input) return;
    onLoad(input);
  };
  window.addEventListener("revimo:input", handler);
  return () => window.removeEventListener("revimo:input", handler);
}

function detectLanguageName(text: string): string | null {
  if (!text.trim()) return null;
  const kanaCount = (text.match(/[\u3040-\u309f\u30a0-\u30ff]/g) ?? []).length;
  const totalChars = text.replace(/\s/g, "").length;
  if (totalChars > 0 && kanaCount / totalChars >= 0.1) return "Japanese";
  if (/[\uac00-\ud7af]/.test(text)) return "Korean";
  if (/[\u4e00-\u9fff]/.test(text)) return "Chinese";
  if (/[\u0600-\u06ff]/.test(text)) return "Arabic";
  if (/[\u0400-\u04ff]/.test(text)) return "Russian";
  if (/[\u0e00-\u0e7f]/.test(text)) return "Thai";
  if (/[\u0900-\u097f]/.test(text)) return "Hindi";
  return "English";
}

async function hashReviewText(reviewText: string): Promise<string> {
  const normalized = reviewText.trim().toLowerCase();
  const data = new TextEncoder().encode(normalized);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function Spinner({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      className={`animate-spin ${className}`}
      fill="none"
      viewBox="0 0 24 24"
    >
      <circle
        className="opacity-25"
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="4"
      />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
      />
    </svg>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function DuplicateWarning({ data, onCancel, onContinue }: { data: Record<string, any>; onCancel: () => void; onContinue: () => void }) {
  const reviewDate: string = data.reviewDate?.toDate
    ? data.reviewDate.toDate().toLocaleDateString("en-CA")
    : "";
  return (
    <div className="bg-amber-50 border border-amber-300 rounded-lg p-4 space-y-3">
      <p className="text-sm text-amber-800 font-medium">This review may already be registered:</p>
      <dl className="text-xs text-amber-900 space-y-1">
        <div className="flex gap-2"><dt className="text-amber-600 w-24 shrink-0">OTA</dt><dd>{data.ota}</dd></div>
        <div className="flex gap-2"><dt className="text-amber-600 w-24 shrink-0">Review Date</dt><dd>{reviewDate}</dd></div>
        {data.guestName && <div className="flex gap-2"><dt className="text-amber-600 w-24 shrink-0">Guest Name</dt><dd>{data.guestName}</dd></div>}
        {data.nationality && <div className="flex gap-2"><dt className="text-amber-600 w-24 shrink-0">Nationality</dt><dd>{data.nationality}</dd></div>}
        {data.reviewText && <div className="flex gap-2"><dt className="text-amber-600 w-24 shrink-0">Review</dt><dd className="line-clamp-3">{data.reviewText}</dd></div>}
      </dl>
      <p className="text-sm text-amber-800 font-medium">Continue anyway?</p>
      <div className="flex gap-2">
        <button onClick={onCancel} className="flex-1 py-1.5 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors">Cancel</button>
        <button onClick={onContinue} className="flex-1 py-1.5 text-sm bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition-colors">Continue</button>
      </div>
    </div>
  );
}

export default function GenerateTab() {
  const { user } = useAuth();

  const [hotels, setHotels] = useState<Hotel[]>([]);
  const [selectedHotelId, setSelectedHotelId] = useState("");
  const [ota, setOta] = useState<OTA | "">("");
  const [reviewDate, setReviewDate] = useState("");
  const [rating, setRating] = useState(8.0);
  const [isInhouse, setIsInhouse] = useState(false);
  const [reviewText, setReviewText] = useState("");
  const [guestName, setGuestName] = useState("");
  const [nationality, setNationality] = useState("");
  const [roomType, setRoomType] = useState("");
  const [nights, setNights] = useState("");

  const [generatedReply, setGeneratedReply] = useState("");
  const [staffReply, setStaffReply] = useState("");
  const [feedback, setFeedback] = useState<"good" | "bad" | null>(null);
  const [feedbackComment, setFeedbackComment] = useState("");
  const [staffName, setStaffName] = useState("");

  const [generating, setGenerating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showDuplicateWarning, setShowDuplicateWarning] = useState(false);
  const [duplicateContinueAction, setDuplicateContinueAction] = useState<(() => void) | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [duplicateReviewData, setDuplicateReviewData] = useState<Record<string, any> | null>(null);
  const [detectedLang, setDetectedLang] = useState<string | null>(null);
  const [manualReplyLang, setManualReplyLang] = useState<"English" | "Japanese" | null>(null);
  const [submitAttempted, setSubmitAttempted] = useState(false);

  useEffect(() => {
    getDocs(collection(db, "hotels")).then((snap) => {
      const allHotels = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Hotel));
      const visibleHotels =
        user?.role === "manager"
          ? allHotels
          : allHotels.filter((h) => h.id === user?.hotelId);
      setHotels(visibleHotels);
      if (user?.hotelId) setSelectedHotelId(user.hotelId);
    });
  }, [user]);

  // Chrome拡張機能（revimo-extension）との連携:
  // 拡張機能がBooking.com等の口コミページで「Generate Reply with Revimo」ボタンを押すと、
  // 口コミ情報をchrome.storage.localに保存してこのページを開く。
  // ページロード時にその値を読み取ってフォームに自動入力し、読み取り後は削除する。
  useEffect(() => {
    return subscribeExtensionInput({
      onLoad: (input) => {
        if (input.ota) setOta(input.ota as OTA);
        if (input.reviewText) setReviewText(input.reviewText);
        if (input.rating != null) setRating(input.rating);
        if (input.guestName) setGuestName(input.guestName);
        if (input.nationality) setNationality(input.nationality);
        if (input.roomType) setRoomType(input.roomType);
        if (input.nights != null) setNights(String(input.nights));
        if (input.reviewDate) setReviewDate(input.reviewDate);
      },
    });
  }, []);

  useEffect(() => {
    if (reviewText.trim()) {
      setDetectedLang(detectLanguageName(reviewText));
    } else if (nationality.trim()) {
      const n = nationality.trim().toUpperCase();
      setDetectedLang(/^(JP|JAPAN|JAPANESE)$/.test(n) ? "Japanese" : "English");
    } else {
      setDetectedLang(null);
    }
  }, [reviewText, nationality]);

  useEffect(() => {
    if (ota !== "Expedia") setIsInhouse(false);
  }, [ota]);

  const selectedHotel = hotels.find((h) => h.id === selectedHotelId) ?? null;

  const feedbackComplete =
    feedback === "good" || (feedback === "bad" && !!feedbackComment.trim());

  const isBookingComNoText = ota === "Booking.com" && !reviewText.trim();

  const needsManualLang = !reviewText.trim() && !nationality.trim() && !isBookingComNoText;

  const canGenerate =
    !!selectedHotelId &&
    !!ota &&
    !!reviewDate &&
    !generating &&
    !isBookingComNoText &&
    (!needsManualLang || !!manualReplyLang);

  const canRegisterAsDone = isBookingComNoText && !!staffName.trim() && !!selectedHotelId && !!ota && !!reviewDate && !submitting;

  const canSubmit =
    !!staffReply.trim() &&
    !!staffName.trim() &&
    !!selectedHotelId &&
    !!ota &&
    !!reviewDate &&
    feedbackComplete &&
    !submitting;

  const doGenerate = async () => {
    setShowDuplicateWarning(false);
    setGenerating(true);
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hotel: selectedHotel,
          ota,
          reviewDate,
          rating: isInhouse ? undefined : rating,
          isInhouse: isInhouse || undefined,
          guestName: guestName || undefined,
          nationality: nationality || undefined,
          roomType: roomType || undefined,
          nights: nights ? Number(nights) : undefined,
          reviewText,
          detectedLang: detectedLang ?? manualReplyLang,
        }),
      });
      if (!res.ok) throw new Error();
      const { reply } = await res.json();
      setGeneratedReply(reply);
      setStaffReply(reply);
    } catch {
      toast.error("Failed to generate reply. Please try again.");
    } finally {
      setGenerating(false);
    }
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const checkDuplicate = async (reviewTextToHash: string): Promise<Record<string, any> | null> => {
    const reviewTextHash = await hashReviewText(reviewTextToHash);
    const startOfDay = Timestamp.fromDate(new Date(reviewDate + "T00:00:00Z"));
    const nextDayDate = new Date(reviewDate + "T00:00:00Z");
    nextDayDate.setUTCDate(nextDayDate.getUTCDate() + 1);
    const startOfNextDay = Timestamp.fromDate(nextDayDate);
    const q = query(
      collection(db, "reviews"),
      where("hotelId", "==", selectedHotelId),
      where("ota", "==", ota),
      where("reviewDate", ">=", startOfDay),
      where("reviewDate", "<", startOfNextDay)
    );
    const snap = await getDocs(q);
    const match = snap.docs.find((d) => {
      const data = d.data();
      if (data.reviewTextHash !== reviewTextHash) return false;
      if (guestName && data.guestName !== guestName) return false;
      if (nationality && data.nationality !== nationality) return false;
      return true;
    });
    return match ? match.data() : null;
  };

  const handleGenerate = async () => {
    if (!selectedHotel) return;

    try {
      const duplicate = await checkDuplicate(reviewText);
      if (duplicate) {
        setDuplicateReviewData(duplicate);
        setDuplicateContinueAction(() => doGenerate);
        setShowDuplicateWarning(true);
        return;
      }
    } catch {
      // duplicate check failed, proceed
    }

    await doGenerate();
  };

  const doSubmit = async () => {
    // Translate
    let reviewTextEn: string | null = null;
    let reviewTextLang: string | null = null;
    if (reviewText.trim()) try {
      const res = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: reviewText }),
      });
      if (res.ok) {
        const data = await res.json();
        reviewTextEn = data.translatedText;
        reviewTextLang = data.detectedLanguage;
      } else {
        toast("Translation failed. The review will be saved without English translation.", {
          icon: "⚠️",
        });
      }
    } catch {
      toast("Translation failed. The review will be saved without English translation.", {
        icon: "⚠️",
      });
    }

    // Firestore write
    try {
      const reviewTextHash = await hashReviewText(reviewText);
      const reviewDateTs = Timestamp.fromDate(
        new Date(reviewDate + "T00:00:00Z")
      );

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const docData: Record<string, any> = {
        hotelId: selectedHotelId,
        ota,
        reviewDate: reviewDateTs,
        reviewText,
        reviewTextHash,
        staffReply,
        staffName,
        feedback,
        status: "pending",
        submittedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      if (isInhouse) docData.isInhouse = true;
      if (!isInhouse) docData.rating = rating;
      if (generatedReply) docData.generatedReply = generatedReply;
      if (guestName) docData.guestName = guestName;
      if (nationality) docData.nationality = nationality;
      if (roomType) docData.roomType = roomType;
      if (nights) docData.nights = Number(nights);
      if (feedback === "bad" && feedbackComment) docData.feedbackComment = feedbackComment;
      if (reviewTextLang) docData.reviewTextLang = reviewTextLang;
      if (reviewTextEn) docData.reviewTextEn = reviewTextEn;

      await addDoc(collection(db, "reviews"), docData);

      toast.success("Submitted for approval.");
      resetForm();
    } catch {
      toast.error("Failed to submit. Please try again.");
      setSubmitting(false);
    }
  };

  const handleSubmit = async () => {
    setSubmitAttempted(true);
    if (!canSubmit) return;
    setSubmitting(true);
    await doSubmit();
  };

  const doRegisterAsDone = async () => {
    setShowDuplicateWarning(false);
    setSubmitting(true);
    try {
      const reviewDateTs = Timestamp.fromDate(new Date(reviewDate + "T00:00:00Z"));
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const docData: Record<string, any> = {
        hotelId: selectedHotelId,
        ota,
        reviewDate: reviewDateTs,
        reviewText: "",
        reviewTextHash: await hashReviewText(""),
        staffName,
        status: "done",
        doneAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (isInhouse) docData.isInhouse = true;
      if (!isInhouse) docData.rating = rating;
      if (guestName) docData.guestName = guestName;
      if (nationality) docData.nationality = nationality;
      if (roomType) docData.roomType = roomType;
      if (nights) docData.nights = Number(nights);
      await addDoc(collection(db, "reviews"), docData);
      toast.success("Registered.");
      resetForm();
    } catch {
      toast.error("Failed to register. Please try again.");
      setSubmitting(false);
    }
  };

  const handleRegisterAsDone = async () => {
    setSubmitAttempted(true);
    if (!canRegisterAsDone) return;

    try {
      const duplicate = await checkDuplicate("");
      if (duplicate) {
        setDuplicateReviewData(duplicate);
        setDuplicateContinueAction(() => doRegisterAsDone);
        setShowDuplicateWarning(true);
        return;
      }
    } catch {
      // duplicate check failed, proceed
    }

    await doRegisterAsDone();
  };

  const resetForm = () => {
    setOta("");
    setReviewDate("");
    setRating(8.0);
    setIsInhouse(false);
    setReviewText("");
    setGuestName("");
    setNationality("");
    setRoomType("");
    setNights("");
    setGeneratedReply("");
    setStaffReply("");
    setFeedback(null);
    setFeedbackComment("");
    setStaffName("");
    setManualReplyLang(null);
    setSubmitting(false);
    setSubmitAttempted(false);
    setShowDuplicateWarning(false);
  };

  return (
    <div className="grid grid-cols-2 gap-6">
      {/* ── Left column: Review Input ── */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-5">
        <h2 className="text-base font-semibold text-gray-900">Review Input</h2>

        {/* Hotel */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Hotel <span className="text-red-500">*</span>
          </label>
          <div className="flex gap-2">
            {hotels.map((hotel) => (
              <button
                key={hotel.id}
                onClick={() => setSelectedHotelId(hotel.id)}
                className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${
                  selectedHotelId === hotel.id
                    ? "bg-blue-600 text-white border-blue-600"
                    : "bg-white text-gray-700 border-gray-300 hover:border-blue-400"
                }`}
              >
                {hotel.nameEn}
              </button>
            ))}
          </div>
        </div>

        {/* OTA */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            OTA / Platform <span className="text-red-500">*</span>
          </label>
          <select
            value={ota}
            onChange={(e) => setOta(e.target.value as OTA)}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">Select platform...</option>
            {OTA_OPTIONS.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        </div>

        {/* Review Date */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Review Date <span className="text-red-500">*</span>
          </label>
          <input
            type="date"
            value={reviewDate}
            onChange={(e) => setReviewDate(e.target.value)}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {/* Inhouse checkbox (Expedia only) */}
        {ota === "Expedia" && (
          <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
            <input
              type="checkbox"
              checked={isInhouse}
              onChange={(e) => setIsInhouse(e.target.checked)}
              className="w-4 h-4 rounded border-gray-300 text-blue-600"
            />
            Inhouse Review (no rating)
          </label>
        )}

        {/* Rating */}
        {!isInhouse && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Rating <span className="text-red-500">*</span>
              <span className="ml-2 text-blue-600 font-semibold">
                {rating.toFixed(1)}
              </span>
              <span className="text-gray-400"> / 10</span>
            </label>
            <input
              type="range"
              min={0}
              max={10}
              step={0.1}
              value={rating}
              onChange={(e) => setRating(Number(e.target.value))}
              className="w-full accent-blue-600"
            />
            <div className="flex justify-between text-xs text-gray-400 mt-1">
              <span>0</span>
              <span>10</span>
            </div>
          </div>
        )}

        {/* Review Text */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Review Text
          </label>
          <textarea
            value={reviewText}
            onChange={(e) => setReviewText(e.target.value)}
            rows={5}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
            placeholder="Paste the guest review here..."
          />
          {detectedLang && reviewText.trim() && (
            <p className="text-xs text-gray-500 mt-1">
              Auto-detected: {detectedLang}
            </p>
          )}
        </div>

        {/* Optional fields */}
        <div>
          <div className="flex items-center gap-3 my-2">
            <div className="flex-1 border-t border-gray-200" />
            <span className="text-xs font-medium text-gray-400 tracking-widest">
              OPTIONAL
            </span>
            <div className="flex-1 border-t border-gray-200" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">
                Guest Name
              </label>
              <input
                type="text"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="e.g. John"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">
                Nationality
              </label>
              <input
                type="text"
                value={nationality}
                onChange={(e) => setNationality(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="e.g. Japanese"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">
                Room Type
              </label>
              <input
                type="text"
                value={roomType}
                onChange={(e) => setRoomType(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="e.g. Deluxe Double"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">
                Nights
              </label>
              <input
                type="number"
                min={1}
                value={nights}
                onChange={(e) => setNights(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="e.g. 3"
              />
            </div>
          </div>
        </div>

        {/* Duplicate warning */}
        {/* Booking.com no-text: register as done */}
        {isBookingComNoText ? (
          <div className="space-y-4">
            <div className="bg-amber-50 border border-amber-300 rounded-lg p-4">
              <p className="text-sm text-amber-800">
                Booking.com reviews without text cannot be replied to. You can register this review for statistics only.
              </p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Your Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                className={`w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                  submitAttempted && !staffName.trim() ? "border-red-400" : "border-gray-300"
                }`}
                placeholder="Your name"
              />
            </div>
            {showDuplicateWarning && duplicateReviewData && (
              <DuplicateWarning
                data={duplicateReviewData}
                onCancel={() => { setShowDuplicateWarning(false); setDuplicateReviewData(null); }}
                onContinue={() => duplicateContinueAction?.()}
              />
            )}
            <button
              onClick={handleRegisterAsDone}
              disabled={!canRegisterAsDone}
              className="w-full flex items-center justify-center gap-2 bg-gray-800 text-white rounded-lg py-2.5 text-sm font-medium hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              {submitting && <Spinner />}
              {submitting ? "Registering..." : "Register for Statistics"}
            </button>
          </div>
        ) : (
          <>
            {needsManualLang && (
              <div className="space-y-2">
                <p className="text-xs text-gray-500">
                  Please select a reply language (no review text or nationality provided).
                </p>
                <div className="flex gap-2">
                  {(["English", "Japanese"] as const).map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => setManualReplyLang(lang)}
                      className={`flex-1 py-1.5 rounded-lg text-sm font-medium border transition-colors ${
                        manualReplyLang === lang
                          ? "bg-blue-600 text-white border-blue-600"
                          : "bg-white text-gray-700 border-gray-300 hover:border-blue-400"
                      }`}
                    >
                      {lang}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {showDuplicateWarning && duplicateReviewData && (
              <DuplicateWarning
                data={duplicateReviewData}
                onCancel={() => { setShowDuplicateWarning(false); setDuplicateReviewData(null); }}
                onContinue={() => duplicateContinueAction?.()}
              />
            )}
            <button
              onClick={handleGenerate}
              disabled={!canGenerate}
              className="w-full flex items-center justify-center gap-2 bg-gray-800 text-white rounded-lg py-2.5 text-sm font-medium hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              {generating && <Spinner />}
              {generating ? "Generating..." : "Generate Reply"}
            </button>
          </>
        )}
      </div>

      {/* ── Right column: Reply & Submission ── */}
      {!isBookingComNoText && <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-5">
        <h2 className="text-base font-semibold text-gray-900">
          Reply & Submission
        </h2>

        {/* Generated by AI */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Generated by AI
          </label>
          <div className="relative">
            {generating ? (
              <div className="flex items-center justify-center h-32 bg-gray-50 border border-gray-200 rounded-lg">
                <Spinner className="h-5 w-5 text-gray-400" />
              </div>
            ) : (
              <textarea
                readOnly
                value={generatedReply}
                rows={6}
                className="w-full bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm text-gray-700 resize-none cursor-default"
                placeholder="Generated reply will appear here..."
              />
            )}
          </div>
        </div>

        {/* Your Reply */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Your Reply <span className="text-red-500">*</span>
          </label>
          <textarea
            value={staffReply}
            onChange={(e) => setStaffReply(e.target.value)}
            rows={12}
            className="w-full border-2 border-blue-400 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
            placeholder="Edit the reply here before submitting..."
          />
        </div>

        {/* AI Reply Quality */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            AI Reply Quality <span className="text-red-500">*</span>
          </label>
          <div className="flex gap-2">
            <button
              onClick={() => setFeedback("good")}
              className={`flex-1 py-2 rounded-lg text-sm font-medium border transition-colors ${
                feedback === "good"
                  ? "bg-green-600 text-white border-green-600"
                  : "bg-white text-gray-700 border-gray-300 hover:border-green-400"
              }`}
            >
              Good
            </button>
            <button
              onClick={() => setFeedback("bad")}
              className={`flex-1 py-2 rounded-lg text-sm font-medium border transition-colors ${
                feedback === "bad"
                  ? "bg-red-600 text-white border-red-600"
                  : "bg-white text-gray-700 border-gray-300 hover:border-red-400"
              }`}
            >
              Bad
            </button>
          </div>

          {feedback === "bad" && (
            <div className="mt-2">
              <textarea
                value={feedbackComment}
                onChange={(e) => setFeedbackComment(e.target.value)}
                rows={2}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                placeholder="What was wrong?"
              />
            </div>
          )}

          {submitAttempted && !feedbackComplete && (
            <p className="text-xs text-red-500 mt-1">Required to submit</p>
          )}
        </div>

        {/* Your Name */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Your Name <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            value={staffName}
            onChange={(e) => setStaffName(e.target.value)}
            className={`w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 ${
              submitAttempted && !staffName.trim()
                ? "border-red-400"
                : "border-gray-300"
            }`}
            placeholder="Your name"
          />
        </div>


        {/* Submit button */}
        <button
          onClick={handleSubmit}
          disabled={!canSubmit}
          className="w-full flex items-center justify-center gap-2 bg-blue-600 text-white rounded-lg py-2.5 text-sm font-medium hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          {submitting && <Spinner />}
          {submitting ? "Submitting..." : "Submit for Approval"}
        </button>
      </div>}
    </div>
  );
}
