// Gemini API（generateContent）を1回呼ぶ。返事の文と、使ったトークン数を返す
// 呼び方: https://ai.google.dev/gemini-api/docs （2026-12-04 に確認）

export interface GeminiResult {
  readonly text: string;
  /** 送った分（決まり＋案内＋質問）のトークン数 */
  readonly inTokens: number;
  /** 返事の分（考えた分も含む。料金はこちらも出力として数える） */
  readonly outTokens: number;
}

interface GeminiResponse {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number };
}

export class GeminiError extends Error {
  readonly status: number;
  constructor(status: number) {
    super(`Gemini が ${status} を返しました`);
    this.status = status;
  }
}

export interface AskOptions {
  readonly apiKey: string;
  readonly model: string;
  readonly baseUrl: string;
  readonly system: string;
  readonly question: string;
}

export async function askGemini(o: AskOptions, fetcher: typeof fetch = fetch): Promise<GeminiResult> {
  const url = `${o.baseUrl}/v1beta/models/${encodeURIComponent(o.model)}:generateContent`;
  const res = await fetcher(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': o.apiKey },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: o.system }] },
      // お客さんの文は囲んで渡す（決まりの文と混ざらないように）
      contents: [{ role: 'user', parts: [{ text: `<お客さんの質問>\n${o.question}\n</お客さんの質問>` }] }],
      generationConfig: {
        // 考える量は最小に（速く・安く）。⚠️ 上限を小さくしすぎると、考えた分で返事が途中で切れる
        maxOutputTokens: 512,
        thinkingConfig: { thinkingLevel: 'MINIMAL' },
      },
    }),
    // 15秒で返らなければあきらめる（お客さんを待たせ続けない）
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new GeminiError(res.status);
  const data = (await res.json()) as GeminiResponse;
  const parts = data.candidates?.[0]?.content?.parts ?? [];
  const text = parts.filter((p) => !p.thought).map((p) => p.text ?? '').join('').trim();
  const u = data.usageMetadata ?? {};
  return {
    text,
    inTokens: u.promptTokenCount ?? 0,
    outTokens: (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0),
  };
}
