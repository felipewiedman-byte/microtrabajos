-- Quien registró después puede declarar que su obra es suya (otra cuenta) o una versión/remix autorizado por el titular
ALTER TABLE audio_matches ADD COLUMN declared ENUM('propia','autorizada') NULL, ADD COLUMN declared_note VARCHAR(200) NULL, ADD COLUMN declared_at DATETIME NULL;
