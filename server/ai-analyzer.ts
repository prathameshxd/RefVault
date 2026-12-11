import fs from 'node:fs';
import path from 'node:path';
import { getRawSettings } from './db.js';
import { VAULT_DIR } from './paths.js';
import type { DesignAnalysis, ReferenceItem } from './types.js';

const ANALYSIS_PROMPT = `You are an elite product designer analyzing a UI/UX reference screenshot so another AI can recreate high-craft UI without needing to re-read the image.
Return ONLY valid JSON (no markdown fences) with these exact keys:
{
  "summary": "1-2 sentence distilled aesthetic & functional summary",
  "layoutStructure": "Grid columns, hierarchy, sticky/fixed regions, proportions, card density",
  "typography": "Font personality (serif/sans/mono), weight contrast, scale hierarchy, tracking",
  "colorUsage": "How canvas, surfaces, borders, text hierarchy, and primary/accent colors interact",
  "spacingAndRhythm": "Padding scale, border radius feel, hairline borders vs shadows, breathing room",
  "components": ["list", "of", "notable", "UI", "components"],
  "cssTokensHint": "Concise CSS/Tailwind token summary e.g. bg-[#FAF9F6] border-[#E5E0D8] rounded-xl"
}`;

function parseAnalysisJson(rawText: string, analyzedBy: string): DesignAnalysis {
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  const parsed = JSON.parse(cleaned) as Record<string, unknown>;
  return {
    summary: typeof parsed.summary === 'string' ? parsed.summary : undefined,
    layoutStructure: typeof parsed.layoutStructure === 'string' ? parsed.layoutStructure : undefined,
    typography: typeof parsed.typography === 'string' ? parsed.typography : undefined,
    colorUsage: typeof parsed.colorUsage === 'string' ? parsed.colorUsage : undefined,
    spacingAndRhythm: typeof parsed.spacingAndRhythm === 'string' ? parsed.spacingAndRhythm : undefined,
    components: Array.isArray(parsed.components)
      ? parsed.components.filter((x): x is string => typeof x === 'string')
      : undefined,
    cssTokensHint: typeof parsed.cssTokensHint === 'string' ? parsed.cssTokensHint : undefined,
    analyzedBy,
    analyzedAt: new Date().toISOString(),
  };
}

export async function analyzeReferenceWithAI(ref: ReferenceItem): Promise<DesignAnalysis> {
  const raw = getRawSettings();
  const provider = raw.aiProvider || 'none';
  const apiKey = (raw.aiApiKey || '').trim();
  if (provider === 'none' || !apiKey) {
    throw new Error(
      'No AI API key configured in Settings. You can either add an Anthropic/OpenAI/Gemini key in Settings, or let Claude analyze it via MCP (save_design_analysis) during chat.',
    );
  }

  const aiFile = path.join(VAULT_DIR, ref.aiPath);
  const imgBytes = await fs.promises.readFile(aiFile);
  const base64 = imgBytes.toString('base64');

  if (provider === 'anthropic') {
    const model = raw.aiModel || 'claude-sonnet-4-20250514';
    const resp = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: 800,
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'image',
                source: { type: 'base64', media_type: 'image/webp', data: base64 },
              },
              { type: 'text', text: ANALYSIS_PROMPT },
            ],
          },
        ],
      }),
    });
    if (!resp.ok) {
      throw new Error(`Anthropic API error (${resp.status}): ${await resp.text()}`);
    }
    const json = (await resp.json()) as { content?: Array<{ type: string; text?: string }> };
    const text = json.content?.find((c) => c.type === 'text')?.text || '';
    return parseAnalysisJson(text, `anthropic:${model}`);
  }

  if (provider === 'openai') {
    const model = raw.aiModel || 'gpt-4o-mini';
    const resp = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        max_tokens: 800,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: ANALYSIS_PROMPT },
              {
                type: 'image_url',
                image_url: { url: `data:image/webp;base64,${base64}` },
              },
            ],
          },
        ],
      }),
    });
    if (!resp.ok) {
      throw new Error(`OpenAI API error (${resp.status}): ${await resp.text()}`);
    }
    const json = (await resp.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = json.choices?.[0]?.message?.content || '';
    return parseAnalysisJson(text, `openai:${model}`);
  }

  if (provider === 'gemini') {
    const model = raw.aiModel || 'gemini-2.5-flash';
    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { inline_data: { mime_type: 'image/webp', data: base64 } },
                { text: ANALYSIS_PROMPT },
              ],
            },
          ],
        }),
      },
    );
    if (!resp.ok) {
      throw new Error(`Gemini API error (${resp.status}): ${await resp.text()}`);
    }
    const json = (await resp.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = json.candidates?.[0]?.content?.parts?.[0]?.text || '';
    return parseAnalysisJson(text, `gemini:${model}`);
  }

  throw new Error(`Unsupported AI provider: ${provider}`);
}
