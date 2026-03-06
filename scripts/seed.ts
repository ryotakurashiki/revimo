/**
 * シーダースクリプト
 *
 * 実行方法:
 *   export FIREBASE_SERVICE_ACCOUNT_PATH=/path/to/serviceAccountKey.json
 *   npx tsx scripts/seed.ts
 *
 * 以下を作成します:
 *   - hotels/hotelA, hotels/hotelB
 *   - Auth ユーザー × 3（manager 1, staff 2）
 *   - users/{uid} × 3
 */

import * as admin from "firebase-admin";
import { readFileSync } from "fs";

// ─── 初期化 ──────────────────────────────────────────────────────────────────

const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
if (!serviceAccountPath) {
  console.error("Error: FIREBASE_SERVICE_ACCOUNT_PATH is not set.");
  process.exit(1);
}

const serviceAccount = JSON.parse(readFileSync(serviceAccountPath, "utf-8"));

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

const auth = admin.auth();
const db = admin.firestore();
const FieldValue = admin.firestore.FieldValue;

// ─── シードデータ ─────────────────────────────────────────────────────────────

const hotels = [
  {
    id: "hotelA",
    data: {
      nameEn: "Hotel Alpha",
      nameJa: "ホテル アルファ",
      address: "123 Main Street, City",
      features: [
        "Free Wi-Fi in all rooms",
        "Rooftop pool with city view",
        "24-hour front desk",
        "On-site restaurant and bar",
        "Complimentary breakfast",
      ],
      replyRule: `- Always greet guests by name if provided.
- Thank the guest for their stay and review.
- Address both positive feedback and any concerns specifically.
- Keep replies concise (3–5 sentences).
- End with an invitation to visit again.
- Use a warm, professional tone.`,
      replyExample: `Dear John,
Thank you so much for your wonderful review! We are thrilled to hear that you enjoyed our rooftop pool and the complimentary breakfast. Your kind words about our staff truly mean a lot to us. We hope to welcome you back to Hotel Alpha very soon!

Warm regards,
Hotel Alpha Team`,
    },
  },
  {
    id: "hotelB",
    data: {
      nameEn: "Hotel Beta",
      nameJa: "ホテル ベータ",
      address: "456 Ocean Avenue, Beachside",
      features: [
        "Beachfront location",
        "Spa and wellness center",
        "Kids club and family amenities",
        "Multiple dining options",
        "Free airport shuttle",
      ],
      replyRule: `- Address the guest by name whenever possible.
- Express genuine gratitude for the review.
- Highlight specific points mentioned by the guest.
- For negative feedback, apologize sincerely and mention improvements.
- Keep the tone friendly and approachable.
- Sign off with the hotel name.`,
      replyExample: `Dear Sarah,
Thank you for choosing Hotel Beta and for sharing your experience with us! We're delighted that you loved our beachfront location and spa facilities. We sincerely apologize for any inconvenience with the check-in process and have already taken steps to improve. We look forward to making your next stay even more memorable!

Best wishes,
Hotel Beta Team`,
    },
  },
];

const users = [
  {
    email: "manager@example.com",
    password: "Password123!",
    displayName: "Manager",
    role: "manager",
    hotelId: "hotelA",
  },
  {
    email: "staff1@example.com",
    password: "Password123!",
    displayName: "Staff One",
    role: "staff",
    hotelId: "hotelA",
  },
  {
    email: "staff2@example.com",
    password: "Password123!",
    displayName: "Staff Two",
    role: "staff",
    hotelId: "hotelB",
  },
];

// ─── 実行 ─────────────────────────────────────────────────────────────────────

async function seed() {
  console.log("Seeding Firestore...\n");

  // Hotels
  for (const hotel of hotels) {
    await db
      .collection("hotels")
      .doc(hotel.id)
      .set({
        ...hotel.data,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    console.log(`✓ Hotel created: ${hotel.id} (${hotel.data.nameEn})`);
  }

  // Auth users + Firestore user docs
  for (const user of users) {
    let uid: string;

    // Auth ユーザー作成（既に存在する場合はスキップ）
    try {
      const existing = await auth.getUserByEmail(user.email);
      uid = existing.uid;
      console.log(`  Auth user already exists, skipping: ${user.email}`);
    } catch {
      const created = await auth.createUser({
        email: user.email,
        password: user.password,
        displayName: user.displayName,
      });
      uid = created.uid;
      console.log(`✓ Auth user created: ${user.email}`);
    }

    // Firestore users ドキュメント
    await db
      .collection("users")
      .doc(uid)
      .set({
        displayName: user.displayName,
        role: user.role,
        hotelId: user.hotelId,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    console.log(`✓ Firestore user doc created: ${user.email} (${user.role})`);
  }

  console.log("\nSeeding complete!");
  console.log("\nCredentials:");
  for (const user of users) {
    console.log(`  [${user.role}] ${user.email} / ${user.password}`);
  }
}

seed().catch((err) => {
  console.error("Seeding failed:", err);
  process.exit(1);
});
