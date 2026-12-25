-- NAAM Foundation database. Safe to run again: existing tables are kept.

-- 1. Everyone in the system. Vendors are stored here too, but cannot log in.
CREATE TABLE IF NOT EXISTS user_master (
  user_id       SERIAL PRIMARY KEY,
  full_name     VARCHAR(120) NOT NULL,
  email         VARCHAR(150) UNIQUE,
  mobile        VARCHAR(10)  NOT NULL UNIQUE,
  password_hash TEXT,
  role          VARCHAR(20)  NOT NULL CHECK (role IN ('SUPERADMIN','SUBADMIN','DRIVER','FIELD_EXECUTIVE','VENDOR')),
  dl_number     VARCHAR(30),              -- drivers only
  dl_expiry     DATE,                     -- drivers only
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Vehicles
CREATE TABLE IF NOT EXISTS vehicle_master (
  vehicle_id           SERIAL PRIMARY KEY,
  vendor_id            INT REFERENCES user_master(user_id),
  vehicle_model        VARCHAR(80) NOT NULL,
  vehicle_number       VARCHAR(20) NOT NULL UNIQUE,
  capacity             INT NOT NULL CHECK (capacity > 0),   -- maximum kits
  fuel_type            VARCHAR(20),
  insurance_valid_till DATE,               -- not used any more, kept for the old records
  is_active            BOOLEAN NOT NULL DEFAULT TRUE,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Godowns
CREATE TABLE IF NOT EXISTS godown_master (
  godown_id   SERIAL PRIMARY KEY,
  godown_name VARCHAR(120) NOT NULL,
  address     TEXT,
  latitude    DOUBLE PRECISION NOT NULL,
  longitude   DOUBLE PRECISION NOT NULL,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Villages
CREATE TABLE IF NOT EXISTS village_master (
  village_id      SERIAL PRIMARY KEY,
  village_name    VARCHAR(120) NOT NULL,
  taluka          VARCHAR(80),
  district        VARCHAR(80),
  latitude        DOUBLE PRECISION NOT NULL,
  longitude       DOUBLE PRECISION NOT NULL,
  geofence_meters INT NOT NULL DEFAULT 100 CHECK (geofence_meters > 0),
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Kit batches and their stock
CREATE TABLE IF NOT EXISTS kit_master (
  kit_id         SERIAL PRIMARY KEY,
  kit_title      VARCHAR(120) NOT NULL,
  batch_code     VARCHAR(50)  NOT NULL UNIQUE,
  description    TEXT,
  total_quantity INT NOT NULL CHECK (total_quantity >= 0),
  godown_id      INT NOT NULL REFERENCES godown_master(godown_id),
  is_active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. Beneficiaries. nm_id = the coordinator who sees this person. No login.
CREATE TABLE IF NOT EXISTS beneficiary_master (
  beneficiary_id SERIAL PRIMARY KEY,
  full_name      VARCHAR(120) NOT NULL,
  mobile         VARCHAR(10)  NOT NULL,
  aadhaar_hash   TEXT UNIQUE,              -- full Aadhaar is never stored. Empty = not given
  aadhaar_last4  CHAR(4),
  village_id     INT REFERENCES village_master(village_id), -- empty = not in the system yet, see typed_village
  nm_id          INT REFERENCES user_master(user_id),       -- empty = not in the system yet, see typed_coordinator
  is_active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 7. One journey of one vehicle. All its kits are loaded at one godown.
CREATE TABLE IF NOT EXISTS trip_master (
  trip_id           SERIAL PRIMARY KEY,
  godown_id         INT NOT NULL REFERENCES godown_master(godown_id),
  vehicle_id        INT NOT NULL REFERENCES vehicle_master(vehicle_id),
  driver_id         INT NOT NULL REFERENCES user_master(user_id),
  trip_date         DATE NOT NULL,
  seal_number       VARCHAR(40) NOT NULL,
  trip_status       VARCHAR(20) NOT NULL DEFAULT 'CREATED' CHECK (trip_status IN ('CREATED','IN_TRANSIT','COMPLETED','CANCELLED')),
  loading_photo     TEXT,
  current_latitude  DOUBLE PRECISION,
  current_longitude DOUBLE PRECISION,
  location_at       TIMESTAMPTZ,
  dispatched_at     TIMESTAMPTZ,
  created_by        INT NOT NULL REFERENCES user_master(user_id),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 8. One stop of a trip: the kits for one NM coordinator, with its own OTP.
--    quantity and received_quantity are the totals of all kit types.
CREATE TABLE IF NOT EXISTS assign_master (
  assign_id         SERIAL PRIMARY KEY,
  trip_id           INT NOT NULL REFERENCES trip_master(trip_id),
  nm_id             INT NOT NULL REFERENCES user_master(user_id),
  village_id        INT NOT NULL REFERENCES village_master(village_id),
  quantity          INT NOT NULL CHECK (quantity > 0),
  assign_status     VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (assign_status IN ('PENDING','ARRIVED','RECEIVED','FLAGGED','COMPLETED')),
  nm_otp            VARCHAR(4),
  otp_attempts      INT NOT NULL DEFAULT 0,
  arrived_at        TIMESTAMPTZ,
  received_quantity INT CHECK (received_quantity BETWEEN 0 AND quantity),
  received_photo    TEXT,
  received_at       TIMESTAMPTZ,
  remarks           TEXT,
  resolution_notes  TEXT,
  certificate_no    VARCHAR(40) UNIQUE,
  locked_by         INT REFERENCES user_master(user_id),
  locked_at         TIMESTAMPTZ
);

-- 9. Which kits, and how many, are given at each stop
CREATE TABLE IF NOT EXISTS assign_kit_master (
  assign_kit_id     SERIAL PRIMARY KEY,
  assign_id         INT NOT NULL REFERENCES assign_master(assign_id),
  kit_id            INT NOT NULL REFERENCES kit_master(kit_id),
  quantity          INT NOT NULL CHECK (quantity > 0),
  received_quantity INT CHECK (received_quantity BETWEEN 0 AND quantity),
  UNIQUE (assign_id, kit_id)
);

-- 10. OTPs sent to beneficiaries
CREATE TABLE IF NOT EXISTS otp_master (
  otp_id         SERIAL PRIMARY KEY,
  assign_id      INT NOT NULL REFERENCES assign_master(assign_id),
  beneficiary_id INT NOT NULL REFERENCES beneficiary_master(beneficiary_id),
  otp_code       VARCHAR(4) NOT NULL,
  attempts       INT NOT NULL DEFAULT 0,
  is_used        BOOLEAN NOT NULL DEFAULT FALSE,
  expires_at     TIMESTAMPTZ NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 11. One row for every kit given, with its geotagged photo
CREATE TABLE IF NOT EXISTS distribution_master (
  distribution_id SERIAL PRIMARY KEY,
  assign_id       INT NOT NULL REFERENCES assign_master(assign_id),
  kit_id          INT NOT NULL REFERENCES kit_master(kit_id),
  beneficiary_id  INT NOT NULL REFERENCES beneficiary_master(beneficiary_id),
  kit_serial      VARCHAR(70) NOT NULL UNIQUE,
  photo           TEXT NOT NULL,
  latitude        DOUBLE PRECISION NOT NULL,
  longitude       DOUBLE PRECISION NOT NULL,
  distributed_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (kit_id, beneficiary_id)          -- blocks a second kit from the same batch
);

-- 12. Who did what, and when
CREATE TABLE IF NOT EXISTS audit_log (
  log_id     SERIAL PRIMARY KEY,
  user_id    INT REFERENCES user_master(user_id),
  trip_id    INT REFERENCES trip_master(trip_id),
  assign_id  INT REFERENCES assign_master(assign_id),
  action     VARCHAR(60) NOT NULL,
  details    TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Old databases had one kit type per trip. This moves it to assign_kit_master once.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_schema = current_schema() AND table_name = 'trip_master' AND column_name = 'kit_id') THEN
    ALTER TABLE trip_master ADD COLUMN godown_id INT REFERENCES godown_master(godown_id);
    UPDATE trip_master t SET godown_id = k.godown_id FROM kit_master k WHERE k.kit_id = t.kit_id;
    ALTER TABLE trip_master ALTER COLUMN godown_id SET NOT NULL;
    INSERT INTO assign_kit_master (assign_id, kit_id, quantity, received_quantity)
      SELECT a.assign_id, t.kit_id, a.quantity, a.received_quantity FROM assign_master a JOIN trip_master t USING (trip_id);
    ALTER TABLE trip_master DROP COLUMN kit_id;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_trip_driver    ON trip_master(driver_id);
CREATE INDEX IF NOT EXISTS idx_assign_trip    ON assign_master(trip_id);
CREATE INDEX IF NOT EXISTS idx_assign_nm      ON assign_master(nm_id);
CREATE INDEX IF NOT EXISTS idx_assign_kit     ON assign_kit_master(kit_id);
CREATE INDEX IF NOT EXISTS idx_beneficiary_nm ON beneficiary_master(nm_id);
CREATE INDEX IF NOT EXISTS idx_otp_lookup     ON otp_master(assign_id, beneficiary_id);
-- The live screens read these every few seconds
CREATE INDEX IF NOT EXISTS idx_distribution_assign ON distribution_master(assign_id);
CREATE INDEX IF NOT EXISTS idx_log_assign ON audit_log(assign_id, action);
CREATE INDEX IF NOT EXISTS idx_log_trip   ON audit_log(trip_id, action);

-- Address details of villages, godowns and beneficiaries (added later, so old databases get them here)
ALTER TABLE village_master ADD COLUMN IF NOT EXISTS pincode VARCHAR(6);
ALTER TABLE beneficiary_master
  ADD COLUMN IF NOT EXISTS taluka VARCHAR(80),
  ADD COLUMN IF NOT EXISTS district VARCHAR(80),
  ADD COLUMN IF NOT EXISTS pincode VARCHAR(6);
ALTER TABLE godown_master
  ADD COLUMN IF NOT EXISTS taluka VARCHAR(80),
  ADD COLUMN IF NOT EXISTS district VARCHAR(80),
  ADD COLUMN IF NOT EXISTS pincode VARCHAR(6);


-- 13. "Forgot password": one row for each user who asked. An admin makes the code and tells it to the user.
CREATE TABLE IF NOT EXISTS password_reset_master (
  user_id      INT PRIMARY KEY REFERENCES user_master(user_id) ON DELETE CASCADE,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  code_hash    TEXT,                       -- empty until an admin makes a code. The code itself is never stored
  attempts     INT NOT NULL DEFAULT 0,
  expires_at   TIMESTAMPTZ
);

-- 14. OTPs sent by email for "Forgot password", one row for each user
CREATE TABLE IF NOT EXISTS email_otp_master (
  user_id     INT PRIMARY KEY REFERENCES user_master(user_id) ON DELETE CASCADE,
  code_hash   TEXT,                        -- empty when used or not sent. The OTP itself is never stored
  attempts    INT NOT NULL DEFAULT 0,
  expires_at  TIMESTAMPTZ,
  sent_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  hour_start  TIMESTAMPTZ NOT NULL DEFAULT now(), -- at most MAX_OTP_MAILS in one hour
  hour_count  INT NOT NULL DEFAULT 1
);

-- The Aadhaar number is optional (older databases needed it). Without it, the same name, mobile and village is the same person.
ALTER TABLE beneficiary_master ALTER COLUMN aadhaar_hash DROP NOT NULL, ALTER COLUMN aadhaar_last4 DROP NOT NULL;

-- An Excel file can name a village or coordinator that is not in the system. The name is kept here, and
-- services/linkBeneficiaries.js links the person when that village or coordinator is added.
ALTER TABLE beneficiary_master ALTER COLUMN village_id DROP NOT NULL, ALTER COLUMN nm_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS typed_village VARCHAR(120),
  ADD COLUMN IF NOT EXISTS typed_coordinator VARCHAR(120);
DROP INDEX IF EXISTS beneficiary_same_person_key;
CREATE UNIQUE INDEX beneficiary_same_person_key ON beneficiary_master (mobile, lower(regexp_replace(full_name, '\s+', ' ', 'g')),
  coalesce(village_id::text, 'n:' || lower(regexp_replace(coalesce(typed_village, ''), '\s+', ' ', 'g')))) WHERE aadhaar_hash IS NULL;
