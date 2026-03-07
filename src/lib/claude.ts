import Anthropic from "@anthropic-ai/sdk";
import { Hotel } from "@/types";

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

const MODEL = "claude-sonnet-4-20250514";
const MAX_TOKENS = 1000;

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

  // Layer1: キャッシュ対象のSystem Prompt（例文を含まず固定）
  const systemPrompt = `You are a hotel review reply assistant.

Hotel: ${hotel.nameEn} / ${hotel.nameJa}
Address: ${hotel.address}
Features:
${hotel.features.map((f) => `- ${f}`).join("\n")}
${hotel.hotelFacts?.length ? `\nHotel Facts:\n${hotel.hotelFacts.map((f) => `- ${f}`).join("\n")}` : ""}
Reply Rules:
${hotel.replyRule}`;

  // Layer2: キャッシュ対象外のUser Prompt
  const userLines: string[] = [
    `Example Replies:`,
    exampleReply,
    "",
    "Please write a reply to the following guest review.",
    `Please write your reply in ${replyLanguage}.`,
    "",
    `OTA: ${ota}`,
    `Review Date: ${reviewDate}`,
  ];

  if (!isInhouse && rating !== undefined) {
    userLines.push(`Rating: ${rating} / 10`);
  }
  if (nationality) userLines.push(`Nationality: ${nationality}`);
  if (roomType) userLines.push(`Room Type: ${roomType}`);
  if (nights !== undefined) userLines.push(`Nights: ${nights}`);
  if (guestName) userLines.push(`Guest Name: ${guestName}`);

  userLines.push("Review:", reviewText);

  const userPrompt = userLines.join("\n");

  const response = await anthropic.messages.create({
    model: MODEL,
    max_tokens: MAX_TOKENS,
    system: [
      {
        type: "text",
        text: systemPrompt,
        cache_control: { type: "ephemeral" },
      },
    ],
    messages: [
      {
        role: "user",
        content: userPrompt,
      },
    ],
  });

  const content = response.content[0];
  if (content.type !== "text") {
    throw new Error("Unexpected response type from Claude API");
  }

  return content.text;
}
