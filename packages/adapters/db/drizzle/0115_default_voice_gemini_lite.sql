-- A saved pronunciation row overrides FALLBACK_TTS, so a new default alone would leave the dear voice in use.
-- A migration and not a deploy step: it must run once, or every deploy would undo a later choice in the admin panel.
UPDATE "system_settings"
SET "value" = "value" || '{"modelId": "google/gemini-3.8-flash-lite-tts", "voice": "Aoede"}'::jsonb, "updated_at" = now()
WHERE "key" = 'tts';
