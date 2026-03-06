import { NextRequest, NextResponse } from "next/server";
import { detectAndTranslate } from "@/lib/translate";

export async function POST(req: NextRequest) {
  try {
    const { text } = await req.json();
    const apiKey = process.env.GOOGLE_TRANSLATE_API_KEY!;
    const result = await detectAndTranslate(text, apiKey);
    return NextResponse.json(result);
  } catch (error) {
    console.error("[api/translate]", error);
    return NextResponse.json({ error: "Translation failed" }, { status: 500 });
  }
}
