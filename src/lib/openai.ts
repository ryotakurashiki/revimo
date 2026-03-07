import OpenAI from "openai";
import { Hotel } from "@/types";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

const MODEL = "gpt-5.4";
const CACHE_VERSION = "v1";

interface GenerateReplyParams {
  hotel: Hotel;
  ota: string;
  reviewDate: string;
  rating?: number;
  isInhouse?: boolean;
  guestName?: string;
  nationality?: string;
  roomType?: string;
  nights?: number;
  reviewText: string;
}

export async function generateReply(params: GenerateReplyParams): Promise<string> {
  const {
    hotel,
    ota,
    reviewDate,
    rating,
    isInhouse,
    guestName,
    nationality,
    roomType,
    nights,
    reviewText,
  } = params;

  const isJapanese = /[\u3040-\u309f\u30a0-\u30ff\u4e00-\u9fff]/.test(reviewText);
  const replyLanguage = isJapanese ? "Japanese" : "English";
  const exampleReply = isJapanese ? hotel.replyExampleJa : hotel.replyExample;
  const cacheKey = `${hotel.id}-review-${isJapanese ? "ja" : "en"}-${CACHE_VERSION}`;

  // developer: 固定プロンプト（24hキャッシュ対象）
  const developerPrompt = `You are a hotel review reply assistant.

Hotel: ${hotel.nameEn} / ${hotel.nameJa}
Address: ${hotel.address}
Features:
${hotel.features.map((f) => `- ${f}`).join("\n")}${hotel.hotelFacts?.length ? `\n\nHotel Facts:\n${hotel.hotelFacts.map((f) => `- ${f}`).join("\n")}` : ""}

Reply Rules:
${hotel.replyRule}

Example Replies:
${exampleReply}

Please write your reply in ${replyLanguage}.`;

  // user: リクエストごとに変わる（口コミ情報）
  const userLines: string[] = [
    `OTA: ${ota}`,
    `Review Date: ${reviewDate}`,
  ];

  if (!isInhouse && rating !== undefined) userLines.push(`Rating: ${rating} / 10`);
  if (nationality) userLines.push(`Nationality: ${nationality}`);
  if (roomType) userLines.push(`Room Type: ${roomType}`);
  if (nights !== undefined) userLines.push(`Nights: ${nights}`);
  if (guestName) userLines.push(`Guest Name: ${guestName}`);
  userLines.push("Review:", reviewText);

  const response = await openai.responses.create({
    model: MODEL,
    prompt_cache_retention: "24h",
    prompt_cache_key: cacheKey,
    reasoning: { effort: "low" },
    input: [
      { role: "developer", content: developerPrompt },
      { role: "user", content: userLines.join("\n") },
    ],
  });

  const content = response.output_text;
  if (!content) {
    throw new Error("No content in OpenAI response");
  }

  return content;
}
