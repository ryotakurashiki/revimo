const TRANSLATE_API_URL =
  "https://translation.googleapis.com/language/translate/v2";

interface DetectResult {
  language: string;
}

interface TranslateResult {
  translatedText: string;
  detectedSourceLanguage?: string;
}

/**
 * テキストの言語を検出し、英語に翻訳する。
 * 原文が英語の場合は翻訳せずそのまま返す。
 */
export async function detectAndTranslate(
  text: string,
  apiKey: string
): Promise<{ translatedText: string; detectedLanguage: string }> {
  // まず言語検出
  const detectRes = await fetch(
    `${TRANSLATE_API_URL}/detect?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ q: text }),
    }
  );

  if (!detectRes.ok) {
    throw new Error(`Language detection failed: ${detectRes.statusText}`);
  }

  const detectData = await detectRes.json();
  const detected: DetectResult = detectData.data.detections[0][0];
  const detectedLanguage = detected.language;

  // 英語の場合は翻訳スキップ
  if (detectedLanguage === "en") {
    return { translatedText: text, detectedLanguage };
  }

  // 英語に翻訳
  const translateRes = await fetch(
    `${TRANSLATE_API_URL}?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ q: text, target: "en", format: "text" }),
    }
  );

  if (!translateRes.ok) {
    throw new Error(`Translation failed: ${translateRes.statusText}`);
  }

  const translateData = await translateRes.json();
  const result: TranslateResult = translateData.data.translations[0];

  return { translatedText: result.translatedText, detectedLanguage };
}
