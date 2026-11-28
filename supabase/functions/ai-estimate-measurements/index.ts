// Supabase Edge Function: ai-estimate-measurements
// Port of PaintPro-Web server.ts POST /api/ai/estimate-measurements, so the phone can use it
// without the web server. NOT deployed. To turn it on:
//   supabase secrets set GEMINI_API_KEY=...        (optional: GEMINI_MODEL)
//   supabase functions deploy ai-estimate-measurements
// The Gemini key lives only here, never in the app.
//
// Differences from the web route, on purpose:
// - No made-up "heuristic" figures when the key is missing: it answers 503 and the app says
//   AI measuring isn't set up. Measurements feed client quotations.
// - The rate limit is per user per 10 minutes, kept in this function instance's memory
//   (the same as the web's in-process limit).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { GoogleGenAI } from 'npm:@google/genai@1';

const MODEL = Deno.env.get('GEMINI_MODEL') || 'gemini-3.8-flash';
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX = Number(Deno.env.get('AI_RATE_LIMIT_PER_10_MIN') || 20);
const MAX_IMAGE_CHARS = 15 * 1024 * 1024;
const hits = new Map<string, number[]>();

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (status: number, body: unknown, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json', ...extra } });

function systemPrompt(roomType: string, height: number, qualityTier: string) {
  return `You are a master painting contractor and quantity surveyor with 25+ years experience estimating residential and commercial painting projects in India.
Analyze the provided room/wall/elevation photograph carefully to calculate precise paintable square footage, wall dimensions, openings (doors, windows, wardrobes, archways, ventilators), ceiling area, and recommended surface prep steps.

Adhere to contractor standards:
- Ceiling standard height: ${height} ft unless visual cues indicate otherwise.
- Standard doors: ~21 sqft (3ft x 7ft) or 24.5 sqft (3.5ft x 7ft).
- Standard windows: ~16 sqft (4ft x 4ft) or 20 sqft (4ft x 5ft).
- Sliding glass balconies / French windows: ~45-60 sqft.
- Wall Perimeter estimation: estimate the 4 walls (or visible wall segments) perimeter based on standard room proportions for a "${roomType}".
- Net Paintable Area = Gross Wall Area (Perimeter x Height) - Total Opening Deductions + Ceiling Area (if interior room).
- Rates: Use standard Indian painting contractor market rates (INR / sqft) for "${qualityTier}".

Return your analysis as a valid JSON object matching this exact structure:
{
  "roomName": "${roomType}",
  "estimatedDimensions": { "lengthFt": number, "widthFt": number, "heightFt": number, "floorAreaSqft": number, "perimeterFt": number },
  "detectedOpenings": [
    { "type": "Door" | "Window" | "Wardrobe" | "Tile_Dado" | "Archway" | "Balcony_Slider", "name": string, "widthFt": number, "heightFt": number, "count": number, "totalDeductionSqft": number }
  ],
  "surfaceCondition": {
    "condition": "Good (Smooth)" | "Moderate (Minor Cracks/Patches)" | "Severe (Dampness/Flaking)" | "Fresh Plaster",
    "detectedIssues": string[],
    "recommendedPrepSteps": string[]
  },
  "suggestedCategories": [
    {
      "name": "Interior Painting" | "Exterior Painting" | "Ceiling Painting" | "Doors & Windows" | "Grills & Gates" | "Accent Wall Texture" | "Waterproofing",
      "specification": string,
      "ratePerSqft": number,
      "items": [ { "name": string, "lengthFt": number, "heightFt": number, "quantity": number, "sidesMultiplier": number, "deductionSqft": number, "netSqft": number, "notes": string } ],
      "totalSqft": number,
      "subtotalAmount": number
    }
  ],
  "summary": {
    "totalGrossAreaSqft": number, "totalDeductionsSqft": number, "totalNetPaintableSqft": number, "estimatedContractorCost": number,
    "estimatedDaysRequired": number, "crewSizeRecommended": number, "confidenceScore": number, "aiAnalysisNotes": string
  }
}`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json(405, { success: false, error: 'Use POST.' });

  // 1. Signed-in users only (the platform also checks the JWT unless deployed with --no-verify-jwt).
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return json(401, { success: false, error: 'Sign in to use AI features.' });
  const auth = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { auth: { persistSession: false } });
  const { data: u, error: uErr } = await auth.auth.getUser(token);
  if (uErr || !u.user) return json(401, { success: false, error: 'Your session has expired. Please sign in again.' });

  // 2. Rate limit.
  const now = Date.now();
  const mine = (hits.get(u.user.id) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (mine.length >= RATE_MAX) {
    return json(429, { success: false, error: 'Too many AI requests. Please wait a few minutes.' },
      { 'Retry-After': String(Math.ceil((mine[0] + RATE_WINDOW_MS - now) / 1000)) });
  }
  mine.push(now); hits.set(u.user.id, mine);

  // 3. Input.
  let body: { image?: string; roomType?: string; standardCeilingHeight?: number; qualityTier?: string; additionalNotes?: string };
  try { body = await req.json(); } catch { return json(400, { success: false, error: 'Send JSON.' }); }
  const { image, roomType = 'Living Room', standardCeilingHeight = 10, qualityTier = 'Premium Emulsion', additionalNotes = '' } = body;
  if (!image || typeof image !== 'string') return json(400, { success: false, error: 'Image data (base64) is required for measurement estimation.' });
  if (image.length > MAX_IMAGE_CHARS) return json(413, { success: false, error: 'Photo is too large.' });
  let mimeType = 'image/jpeg';
  let data = image;
  const m = image.match(/^data:([^;]+);base64,(.+)$/);
  if (m) { mimeType = m[1]; data = m[2]; }

  const apiKey = Deno.env.get('GEMINI_API_KEY');
  if (!apiKey) return json(503, { success: false, code: 'not_configured', error: 'AI measuring is not set up on the server yet.' });

  // 4. Ask Gemini.
  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: MODEL,
      contents: { parts: [
        { inlineData: { data, mimeType } },
        { text: `Please analyze this ${roomType} photo. Note: ${String(additionalNotes).slice(0, 500) || 'Identify all walls, ceiling, doors, windows, condition, and paintable sqft.'}` },
      ] },
      config: { systemInstruction: systemPrompt(String(roomType).slice(0, 60), Number(standardCeilingHeight) || 10, String(qualityTier).slice(0, 60)), responseMimeType: 'application/json', temperature: 0.2 },
    });
    const text = response.text || '';
    let parsed: unknown;
    try { parsed = JSON.parse(text.trim()); } catch { parsed = JSON.parse(text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim()); }
    return json(200, { success: true, isFallback: false, data: parsed });
  } catch (e) {
    console.error('ai-estimate-measurements failed', e);
    // Never return made-up figures on failure: measurements feed client quotations.
    return json(502, { success: false, error: 'AI measurement analysis failed. Please try again or measure manually.' });
  }
});
