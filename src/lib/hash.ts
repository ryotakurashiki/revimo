import crypto from "crypto";

/**
 * 重複チェック用のSHA-256ハッシュを生成する。
 * reviewText.trim().toLowerCase() に対して計算する。
 */
export function generateReviewHash(reviewText: string): string {
  return crypto
    .createHash("sha256")
    .update(reviewText.trim().toLowerCase())
    .digest("hex");
}
