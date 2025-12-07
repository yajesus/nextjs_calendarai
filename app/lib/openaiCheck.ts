/**
 * Utility function to check if OpenAI API key is configured
 * @returns boolean indicating if OpenAI API key exists
 */
export function hasOpenAIKey(): boolean {
  return !!process.env.OPENAI_API_KEY;
}

/**
 * Get OpenAI key status (for client-side checks via API)
 * This is a helper that can be used in API routes
 */
export function getOpenAIStatus() {
  const hasKey = hasOpenAIKey();
  return {
    configured: hasKey,
    message: hasKey
      ? "OpenAI API is configured and will be used for enhanced conversations"
      : "OpenAI API key not found. Using rule-based fallback responses.",
  };
}

