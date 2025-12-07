import { NextResponse } from "next/server";
import { getOpenAIStatus } from "../../lib/openaiCheck";

/**
 * GET endpoint to check if OpenAI API key is configured
 * Returns the status without exposing the actual key
 */
export async function GET() {
  try {
    const status = getOpenAIStatus();
    return NextResponse.json(status, { status: 200 });
  } catch (err: any) {
    console.error("⚠️ Error checking OpenAI status:", err.message);
    return NextResponse.json(
      { configured: false, message: "Error checking OpenAI configuration" },
      { status: 500 }
    );
  }
}

