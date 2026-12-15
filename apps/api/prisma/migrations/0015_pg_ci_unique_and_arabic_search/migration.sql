-- Enforce concurrency-safe case-insensitive identifier uniqueness via advisory-locked triggers
-- (parity with MySQL utf8mb4_unicode_ci without Prisma schema drift)
CREATE OR REPLACE FUNCTION enforce_ci_user_username()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  tx_iso text := current_setting('transaction_isolation');
BEGIN
  IF tx_iso <> 'read committed' THEN
    RAISE EXCEPTION 'Case-insensitive uniqueness requires READ COMMITTED isolation level (got %)', tx_iso
      USING ERRCODE = '25001';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('user_username:' || LOWER(NEW."username")));
  IF EXISTS (
    SELECT 1 FROM "User"
    WHERE LOWER("username") = LOWER(NEW."username")
      AND id <> NEW.id
  ) THEN
    RAISE EXCEPTION 'Unique constraint failed on the fields: (username)'
      USING ERRCODE = '23505';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_user_username_ci ON "User";
CREATE TRIGGER trg_user_username_ci
BEFORE INSERT OR UPDATE OF "username" ON "User"
FOR EACH ROW
EXECUTE FUNCTION enforce_ci_user_username();

CREATE OR REPLACE FUNCTION enforce_ci_school_identifiers()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  tx_iso text := current_setting('transaction_isolation');
BEGIN
  IF tx_iso <> 'read committed' THEN
    RAISE EXCEPTION 'Case-insensitive uniqueness requires READ COMMITTED isolation level (got %)', tx_iso
      USING ERRCODE = '25001';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('school_code:' || LOWER(NEW."code")));
  PERFORM pg_advisory_xact_lock(hashtext('school_slug:' || LOWER(NEW."slug")));
  IF EXISTS (
    SELECT 1 FROM "School"
    WHERE (LOWER("code") = LOWER(NEW."code") OR LOWER("slug") = LOWER(NEW."slug"))
      AND id <> NEW.id
  ) THEN
    RAISE EXCEPTION 'Unique constraint failed on the fields: (code, slug)'
      USING ERRCODE = '23505';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_school_identifiers_ci ON "School";
CREATE TRIGGER trg_school_identifiers_ci
BEFORE INSERT OR UPDATE OF "code", "slug" ON "School"
FOR EACH ROW
EXECUTE FUNCTION enforce_ci_school_identifiers();

-- Arabic text normalization function for hamza, alef/ya/ta-marbuta, and diacritics (tashkeel)
CREATE OR REPLACE FUNCTION normalize_arabic(input text)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
AS $$
  SELECT lower(
    translate(
      regexp_replace(coalesce(input, ''), E'[\\u064B-\\u065F\\u0670\\u0640]', '', 'g'),
      'أإآٱىة',
      'اااايه'
    )
  );
$$;
