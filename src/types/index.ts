import { Timestamp } from "firebase/firestore";

export type Role = "manager" | "staff";

export type OTA =
  | "Booking.com"
  | "Agoda"
  | "Expedia"
  | "Trip.com"
  | "Google Map"
  | "Other";

export type ReviewStatus = "pending" | "approved" | "rejected" | "done";

export type Feedback = "good" | "bad";

export type ApprovalResult = "approved" | "rejected";

// ─── Firestore: users/{uid} ───────────────────────────────────────────────────

export interface User {
  uid: string;
  displayName: string;
  role: Role;
  hotelId: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

// ─── Firestore: hotels/{hotelId} ─────────────────────────────────────────────

export interface Hotel {
  id: string;
  nameEn: string;
  nameJa: string;
  address: string;
  features: string[];
  hotelFacts?: string[];
  replyRule: string;
  replyExample: string;
  replyExampleJa: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

// ─── Firestore: hotels/{hotelId}/reviews/{reviewId} ──────────────────────────

export interface Review {
  id: string;
  hotelId: string;

  // 口コミメタ
  ota: OTA;
  reviewDate: Timestamp;
  isInhouse?: boolean;
  guestName?: string;
  nationality?: string;
  roomType?: string;
  nights?: number;
  rating?: number;

  // 口コミ内容
  reviewText: string;
  reviewTextHash: string;
  reviewTextLang?: string;
  reviewTextEn?: string;

  // 返信文（3バージョン）
  generatedReply?: string;
  staffReply?: string;
  finalReply?: string;

  // 承認フロー
  status: ReviewStatus;
  staffName: string;
  managerId?: string;
  managerFeedback?: string;
  submittedAt?: Timestamp;
  managerActionAt?: Timestamp;
  doneAt?: Timestamp;
  approvalResult?: ApprovalResult;

  // LLMフィードバック
  feedback?: Feedback;
  feedbackComment?: string;

  // メタデータ
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

// ─── API: /api/generate ──────────────────────────────────────────────────────

export interface GenerateRequest {
  hotelId: string;
  ota: OTA;
  reviewDate: string;
  rating?: number;
  isInhouse?: boolean;
  guestName?: string;
  nationality?: string;
  roomType?: string;
  nights?: number;
  reviewText: string;
}

export interface GenerateResponse {
  reply: string;
}

// ─── API: /api/translate ─────────────────────────────────────────────────────

export interface TranslateRequest {
  text: string;
}

export interface TranslateResponse {
  translatedText: string;
  detectedLanguage: string;
}

// ─── API: /api/submit ────────────────────────────────────────────────────────

export interface SubmitRequest {
  hotelId: string;
  ota: OTA;
  reviewDate: string;
  rating?: number;
  isInhouse?: boolean;
  guestName?: string;
  nationality?: string;
  roomType?: string;
  nights?: number;
  reviewText: string;
  staffReply: string;
  staffName: string;
  generatedReply?: string;
  feedback: Feedback;
  feedbackComment?: string;
}

// ─── UI helpers ──────────────────────────────────────────────────────────────

export interface ToastMessage {
  id: string;
  type: "success" | "error" | "warning";
  message: string;
}

// Statistics

export interface WeeklyData {
  weekStart: string; // "MM/DD"
  low: number;   // rating <= 7.0
  mid: number;   // 7.1 ~ 8.0
  high: number;  // 8.1+
  avgRating: number | null;
}
