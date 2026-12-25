-- Photo translation is sold with Plus and Pro. The seed only fills plans it creates, so the plans that already exist get the
-- feature here, once: a later change in the admin panel is not undone by the next deploy.
INSERT INTO "plan_feature_access" ("plan_name", "feature_key")
SELECT "name", 'photoTranslate' FROM "rate_limit_plans" WHERE "name" IN ('plus', 'pro', 'unlimited')
ON CONFLICT DO NOTHING;
