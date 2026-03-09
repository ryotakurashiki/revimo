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
 *   - サンプルレビュー（各ステータス）
 */

import * as admin from "firebase-admin";
import { readFileSync } from "fs";
import crypto from "crypto";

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
const Timestamp = admin.firestore.Timestamp;

function hashText(text: string): string {
  return crypto
    .createHash("sha256")
    .update(text.trim().toLowerCase())
    .digest("hex");
}

function daysAgo(n: number): admin.firestore.Timestamp {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - n);
  d.setUTCHours(0, 0, 0, 0);
  return Timestamp.fromDate(d);
}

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
      replyExampleJa: `ジョン様、
この度は素晴らしいレビューをいただき、誠にありがとうございます。屋上プールと朝食をお楽しみいただけたとのこと、大変嬉しく存じます。スタッフへの温かいお言葉も励みになります。またのお越しを心よりお待ちしております。

ホテル アルファ スタッフ一同`,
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
      replyExampleJa: `サラ様、
この度はホテル ベータをお選びいただき、またレビューをお寄せいただき誠にありがとうございます。ビーチフロントの立地とスパ施設をお気に召していただけたこと、大変光栄に存じます。チェックインにご不便をおかけしたことを深くお詫び申し上げます。次回はさらに素晴らしい滞在となるよう努めてまいります。

ホテル ベータ スタッフ一同`,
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

// ─── サンプルレビュー ──────────────────────────────────────────────────────────

const sampleReviews = [
  // hotelA - pending
  {
    hotelId: "hotelA",
    ota: "Booking.com",
    reviewDate: daysAgo(2),
    rating: 9.2,
    guestName: "Emily",
    nationality: "Australian",
    roomType: "Deluxe Double",
    nights: 3,
    reviewText:
      "Absolutely loved our stay! The rooftop pool was stunning and the breakfast spread was incredible. Staff were friendly and helpful throughout. Will definitely be back!",
    reviewTextEn:
      "Absolutely loved our stay! The rooftop pool was stunning and the breakfast spread was incredible. Staff were friendly and helpful throughout. Will definitely be back!",
    reviewTextLang: "en",
    staffReply:
      "Dear Emily, Thank you so much for your wonderful review! We are thrilled to hear that you enjoyed our rooftop pool and breakfast. Our team works hard to ensure every guest has a memorable stay, and your kind words mean the world to us. We look forward to welcoming you back to Hotel Alpha soon!\n\nWarm regards,\nHotel Alpha Team",
    staffName: "Staff One",
    feedback: "good",
    status: "pending",
    submittedAt: daysAgo(1),
  },
  // hotelA - pending (Japanese review)
  {
    hotelId: "hotelA",
    ota: "Agoda",
    reviewDate: daysAgo(3),
    rating: 7.5,
    guestName: "Tanaka",
    nationality: "Japanese",
    roomType: "Standard Twin",
    nights: 2,
    reviewText:
      "部屋は清潔で快適でした。朝食の種類が豊富で満足しています。ただ、チェックインに少し時間がかかりました。",
    reviewTextEn:
      "The room was clean and comfortable. I was satisfied with the variety of breakfast options. However, check-in took a little longer than expected.",
    reviewTextLang: "ja",
    staffReply:
      "Dear Tanaka, Thank you for staying with us and sharing your feedback! We are glad to hear you enjoyed our clean rooms and breakfast variety. We sincerely apologize for the wait during check-in and are working to improve our process. We hope to welcome you back for an even smoother experience!\n\nWarm regards,\nHotel Alpha Team",
    staffName: "Staff One",
    feedback: "good",
    status: "pending",
    submittedAt: daysAgo(2),
  },
  // hotelA - approved
  {
    hotelId: "hotelA",
    ota: "Google Map",
    reviewDate: daysAgo(5),
    rating: 8.5,
    guestName: "Michael",
    nationality: "American",
    nights: 1,
    reviewText:
      "Great location and comfortable rooms. The pool area is a highlight. Service was attentive. Would recommend to friends visiting the city.",
    reviewTextEn:
      "Great location and comfortable rooms. The pool area is a highlight. Service was attentive. Would recommend to friends visiting the city.",
    reviewTextLang: "en",
    staffReply:
      "Dear Michael, Thank you for your kind words! We are delighted you enjoyed our location, rooms, and pool. Our team is dedicated to providing attentive service to all our guests. Thank you for recommending us — we hope to see you again soon!\n\nWarm regards,\nHotel Alpha Team",
    staffName: "Staff One",
    feedback: "good",
    status: "approved",
    approvalResult: "approved",
    submittedAt: daysAgo(4),
    managerActionAt: daysAgo(3),
  },
  // hotelA - rejected
  {
    hotelId: "hotelA",
    ota: "Trip.com",
    reviewDate: daysAgo(6),
    rating: 6.0,
    guestName: "Liu Wei",
    nationality: "Chinese",
    reviewText:
      "房间比照片小很多，设施也比较老旧。早餐还不错，但服务态度一般。性价比不高。",
    reviewTextEn:
      "The room was much smaller than the photos, and the facilities were quite outdated. Breakfast was decent, but the service attitude was average. Not good value for money.",
    reviewTextLang: "zh",
    staffReply:
      "Dear Liu Wei, Thank you for taking the time to share your feedback. We apologize that our room did not meet your expectations. We are continuously working to upgrade our facilities. We hope you will give us another chance to provide a better experience!\n\nWarm regards,\nHotel Alpha Team",
    staffName: "Staff One",
    feedback: "bad",
    feedbackComment: "Generated reply didn't address the value-for-money concern",
    status: "rejected",
    approvalResult: "rejected",
    submittedAt: daysAgo(5),
    managerActionAt: daysAgo(4),
    managerFeedback:
      "Please address the room size discrepancy more specifically and offer a concrete remedy.",
  },
  // hotelA - done (approved path)
  {
    hotelId: "hotelA",
    ota: "Expedia",
    reviewDate: daysAgo(9),
    isInhouse: true,
    guestName: "Sarah",
    nationality: "British",
    nights: 4,
    reviewText:
      "Wonderful stay from start to finish. The staff went above and beyond to make our anniversary special. The room upgrade was a lovely surprise!",
    reviewTextEn:
      "Wonderful stay from start to finish. The staff went above and beyond to make our anniversary special. The room upgrade was a lovely surprise!",
    reviewTextLang: "en",
    staffReply:
      "Dear Sarah, Thank you so much for your heartwarming review! It was our pleasure to celebrate your anniversary with you. Our team is thrilled that the room upgrade added to your special occasion. We hope to be part of many more celebrations with you in the future!\n\nWarm regards,\nHotel Alpha Team",
    staffName: "Staff One",
    feedback: "good",
    status: "done",
    approvalResult: "approved",
    submittedAt: daysAgo(8),
    managerActionAt: daysAgo(7),
    doneAt: daysAgo(6),
  },
  // hotelA - extra reviews for pagination testing (7 reviews to bring rated total to 11)
  {
    hotelId: "hotelA",
    ota: "Booking.com",
    reviewDate: daysAgo(11),
    rating: 8.8,
    guestName: "Anna",
    nationality: "French",
    roomType: "Superior King",
    nights: 2,
    reviewText: "Beautiful hotel with great service. The rooftop view was breathtaking!",
    reviewTextEn: "Beautiful hotel with great service. The rooftop view was breathtaking!",
    reviewTextLang: "en",
    staffReply: "Dear Anna, thank you for your kind review!",
    staffName: "Staff One",
    feedback: "good",
    status: "done",
    approvalResult: "approved",
    submittedAt: daysAgo(10),
    managerActionAt: daysAgo(9),
    doneAt: daysAgo(8),
  },
  {
    hotelId: "hotelA",
    ota: "Agoda",
    reviewDate: daysAgo(13),
    rating: 6.5,
    guestName: "Carlos",
    nationality: "Spanish",
    nights: 1,
    reviewText: "Room was okay but the noise from the street was bothersome at night.",
    reviewTextEn: "Room was okay but the noise from the street was bothersome at night.",
    reviewTextLang: "en",
    staffReply: "Dear Carlos, we apologize for the noise inconvenience.",
    staffName: "Staff One",
    feedback: "good",
    status: "done",
    approvalResult: "approved",
    submittedAt: daysAgo(12),
    managerActionAt: daysAgo(11),
    doneAt: daysAgo(10),
  },
  {
    hotelId: "hotelA",
    ota: "Trip.com",
    reviewDate: daysAgo(15),
    rating: 9.5,
    guestName: "Yuki",
    nationality: "Japanese",
    roomType: "Deluxe Twin",
    nights: 3,
    reviewText: "完璧な滞在でした。スタッフが非常に親切で、部屋も清潔でした。",
    reviewTextEn: "It was a perfect stay. The staff was very kind and the room was clean.",
    reviewTextLang: "ja",
    staffReply: "Dear Yuki, thank you so much for your wonderful review!",
    staffName: "Staff One",
    feedback: "good",
    status: "done",
    approvalResult: "approved",
    submittedAt: daysAgo(14),
    managerActionAt: daysAgo(13),
    doneAt: daysAgo(12),
  },
  {
    hotelId: "hotelA",
    ota: "Google Map",
    reviewDate: daysAgo(18),
    rating: 7.8,
    guestName: "David",
    nationality: "Australian",
    nights: 2,
    reviewText: "Good location and friendly staff. Breakfast could be improved.",
    reviewTextEn: "Good location and friendly staff. Breakfast could be improved.",
    reviewTextLang: "en",
    staffReply: "Dear David, thank you for your feedback on our breakfast.",
    staffName: "Staff One",
    feedback: "good",
    status: "done",
    approvalResult: "approved",
    submittedAt: daysAgo(17),
    managerActionAt: daysAgo(16),
    doneAt: daysAgo(15),
  },
  {
    hotelId: "hotelA",
    ota: "Expedia",
    reviewDate: daysAgo(20),
    rating: 8.2,
    guestName: "Sophie",
    nationality: "German",
    roomType: "Standard Double",
    nights: 4,
    reviewText: "Very comfortable stay. The pool area is amazing and well maintained.",
    reviewTextEn: "Very comfortable stay. The pool area is amazing and well maintained.",
    reviewTextLang: "en",
    staffReply: "Dear Sophie, we are delighted you enjoyed our pool!",
    staffName: "Staff One",
    feedback: "good",
    status: "done",
    approvalResult: "approved",
    submittedAt: daysAgo(19),
    managerActionAt: daysAgo(18),
    doneAt: daysAgo(17),
  },
  {
    hotelId: "hotelA",
    ota: "Booking.com",
    reviewDate: daysAgo(23),
    rating: 5.8,
    guestName: "Marco",
    nationality: "Italian",
    nights: 2,
    reviewText: "The air conditioning in my room was broken and it took a long time to fix.",
    reviewTextEn: "The air conditioning in my room was broken and it took a long time to fix.",
    reviewTextLang: "en",
    staffReply: "Dear Marco, we sincerely apologize for the inconvenience with the AC.",
    staffName: "Staff One",
    feedback: "good",
    status: "done",
    approvalResult: "approved",
    submittedAt: daysAgo(22),
    managerActionAt: daysAgo(21),
    doneAt: daysAgo(20),
  },
  {
    hotelId: "hotelA",
    ota: "Agoda",
    reviewDate: daysAgo(26),
    rating: 9.0,
    guestName: "Min-ji",
    nationality: "Korean",
    roomType: "Deluxe Double",
    nights: 3,
    reviewText: "훌륭한 호텔이었습니다. 직원들이 매우 친절하고 조식도 맛있었어요.",
    reviewTextEn: "It was an excellent hotel. The staff were very kind and the breakfast was delicious.",
    reviewTextLang: "ko",
    staffReply: "Dear Min-ji, thank you for your wonderful review!",
    staffName: "Staff One",
    feedback: "good",
    status: "done",
    approvalResult: "approved",
    submittedAt: daysAgo(25),
    managerActionAt: daysAgo(24),
    doneAt: daysAgo(23),
  },
  // hotelB - pending
  {
    hotelId: "hotelB",
    ota: "Booking.com",
    reviewDate: daysAgo(1),
    rating: 9.0,
    guestName: "Park Jisoo",
    nationality: "Korean",
    roomType: "Ocean View Suite",
    nights: 5,
    reviewText:
      "최고의 해변 뷰였어요! 스파 시설도 훌륭하고 직원들도 매우 친절했습니다. 아이들도 키즈클럽에서 즐거운 시간을 보냈어요.",
    reviewTextEn:
      "It was the best beach view! The spa facilities were excellent and the staff were very kind. The kids also had a great time at the kids club.",
    reviewTextLang: "ko",
    staffReply:
      "Dear Park Jisoo, Thank you for your wonderful review! We are so happy to hear that you and your family enjoyed our ocean view, spa, and kids club. Creating memorable family experiences is what we strive for. We hope to welcome your family back to Hotel Beta very soon!\n\nBest wishes,\nHotel Beta Team",
    staffName: "Staff Two",
    feedback: "good",
    status: "pending",
    submittedAt: daysAgo(1),
  },
  // hotelB - approved
  {
    hotelId: "hotelB",
    ota: "Agoda",
    reviewDate: daysAgo(4),
    rating: 8.8,
    guestName: "James",
    nationality: "Canadian",
    roomType: "Deluxe Beachfront",
    nights: 3,
    reviewText:
      "Fantastic beachfront property! Woke up to the sound of waves every morning. The spa was incredibly relaxing. Free airport shuttle saved us a lot of hassle.",
    reviewTextEn:
      "Fantastic beachfront property! Woke up to the sound of waves every morning. The spa was incredibly relaxing. Free airport shuttle saved us a lot of hassle.",
    reviewTextLang: "en",
    staffReply:
      "Dear James, Thank you for your glowing review! We are delighted that you enjoyed waking up to the ocean sounds and found our spa relaxing. We are also glad our airport shuttle made your journey more convenient. We look forward to welcoming you back for another beachfront escape!\n\nBest wishes,\nHotel Beta Team",
    staffName: "Staff Two",
    feedback: "good",
    status: "approved",
    approvalResult: "approved",
    submittedAt: daysAgo(3),
    managerActionAt: daysAgo(2),
  },
  // hotelB - done (rejected path)
  {
    hotelId: "hotelB",
    ota: "Google Map",
    reviewDate: daysAgo(10),
    rating: 5.5,
    guestName: "Hans",
    nationality: "German",
    reviewText:
      "The location is beautiful but the room was not properly cleaned when we arrived. Found hair in the bathroom and the bed sheets had stains. Disappointing for the price.",
    reviewTextEn:
      "The location is beautiful but the room was not properly cleaned when we arrived. Found hair in the bathroom and the bed sheets had stains. Disappointing for the price.",
    reviewTextLang: "en",
    staffReply:
      "Dear Hans, Thank you for bringing this to our attention. We sincerely apologize for the cleanliness issues you experienced. This is not up to our standards and we have addressed this directly with our housekeeping team. We hope you will give us another opportunity to provide the exceptional stay you deserve.\n\nBest wishes,\nHotel Beta Team",
    finalReply:
      "Dear Hans, We are deeply sorry for the unacceptable cleanliness issues you encountered during your stay. This falls far below our standards. We have implemented immediate corrective measures with our housekeeping team to ensure this never happens again. We would love the opportunity to make this right — please contact us directly so we can discuss a resolution.\n\nBest wishes,\nHotel Beta Team",
    staffName: "Staff Two",
    feedback: "bad",
    feedbackComment: "AI reply was too generic for a serious cleanliness complaint",
    status: "done",
    approvalResult: "rejected",
    submittedAt: daysAgo(9),
    managerActionAt: daysAgo(8),
    managerFeedback:
      "Response needs to be more specific and offer a concrete remedy to the guest.",
    doneAt: daysAgo(7),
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

  // Sample reviews
  console.log("\nSeeding sample reviews...");
  for (const review of sampleReviews) {
    const { hotelId, ...reviewData } = review;
    await db.collection("reviews").add({
        hotelId,
        ...reviewData,
        reviewTextHash: hashText(reviewData.reviewText),
        generatedReply: reviewData.staffReply,
        createdAt: reviewData.submittedAt,
        updatedAt: FieldValue.serverTimestamp(),
      });
    console.log(
      `✓ Review created: [${hotelId}] ${reviewData.ota} - ${reviewData.guestName ?? "anonymous"} (${reviewData.status})`
    );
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
