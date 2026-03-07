import { NextRequest, NextResponse } from "next/server";
import { generateReply } from "@/lib/openai";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const reply = await generateReply(body);
    return NextResponse.json({ reply });
  } catch (error) {
    console.error("[api/generate]", error);
    return NextResponse.json({ error: "Failed to generate reply" }, { status: 500 });
  }
}
