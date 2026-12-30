import { GoogleGenAI } from '@google/genai'
import { getGeminiApiKey } from './_shared.js'

let cachedKey = null
let cachedClient = null

export const DEFAULT_MODEL = 'gemini-helium'

/**
 * Returns a shared server-side GoogleGenAI client configured for the
 * Interactions API with the required AI Studio telemetry header.
 */
export function getGeminiClient() {
  const apiKey = getGeminiApiKey()
  if (!apiKey) return null
  if (cachedClient && cachedKey === apiKey) return cachedClient
  cachedKey = apiKey
  cachedClient = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  })
  return cachedClient
}

/**
 * Executes a stateless structured-JSON Gemini interaction with retry on
 * transient 503/429 spikes.
 */
export async function generateStructuredJson({
  model = DEFAULT_MODEL,
  input,
  systemInstruction,
  schema,
  thinkingLevel,
  attempts = 2,
}) {
  const ai = getGeminiClient()
  if (!ai) {
    const err = new Error('Gemini API key is not configured. Set GEMINI_API_KEY in server env.')
    err.statusCode = 500
    throw err
  }

  let lastError = null
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const request = {
        model,
        input,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema,
        },
      }
      if (systemInstruction) {
        request.system_instruction = systemInstruction
      }
      if (thinkingLevel) {
        request.generation_config = { thinking_level: thinkingLevel }
      }

      const interaction = await ai.interactions.create(request)
      const text = interaction.output_text?.trim()
      if (!text) {
        const err = new Error('Gemini returned no content — check API quota.')
        err.statusCode = 502
        throw err
      }
      const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim()
      let parsedData
      try {
        parsedData = JSON.parse(cleaned)
      } catch {
        const err = new Error('Gemini returned malformed JSON. Please retry generation.')
        err.statusCode = 502
        throw err
      }
      return {
        data: parsedData,
        modelUsed: model,
        thinkingLevel: thinkingLevel || 'default',
      }
    } catch (err) {
      lastError = err
      const status = err?.status || err?.statusCode || err?.response?.status
      const retryable = status === 503 || status === 429 || /503|overloaded|unavailable/i.test(String(err?.message || ''))
      if (!retryable || attempt === attempts) {
        break
      }
      await new Promise((r) => setTimeout(r, 1200 * attempt))
    }
  }
  const err = lastError || new Error('Gemini request failed.')
  const rawStatus = Number(err?.status || err?.statusCode || err?.response?.status || 0)
  const rawBody = typeof err?.body === 'string' ? err.body : ''
  let detail = ''
  let reason = ''
  if (rawBody) {
    try {
      const parsed = JSON.parse(rawBody)
      const root = Array.isArray(parsed) ? parsed[0] : parsed
      const rpcErr = root?.error || root
      detail = rpcErr?.message || ''
      const details = Array.isArray(rpcErr?.details) ? rpcErr.details : []
      const info = details.find((d) => d?.reason)
      reason = info?.reason || ''
      if (!detail) detail = rawBody
    } catch {
      detail = rawBody
    }
  }
  const finalStatus =
    rawStatus >= 400 && rawStatus < 600
      ? rawStatus
      : reason === 'API_KEY_INVALID'
        ? 400
        : 502

  console.error('Gemini API failure:', {
    name: err?.name,
    status: finalStatus,
    reason: reason || undefined,
    detail: (detail || err?.message || '').slice(0, 500),
    keyConfigured: Boolean(getGeminiApiKey()),
  })

  if (reason === 'API_KEY_INVALID' || /API key not valid/i.test(detail || err?.message || '')) {
    const cleanErr = new Error(
      'Server GEMINI_API_KEY is invalid. Update GEMINI_API_KEY in Settings > Secrets and try again.'
    )
    cleanErr.statusCode = 400
    throw cleanErr
  }
  if (detail) {
    const cleanErr = new Error(detail)
    cleanErr.statusCode = finalStatus
    throw cleanErr
  }
  err.statusCode = finalStatus
  throw err
}
