-- Datos de derechos que declara el titular: disquera, distribuidor, sociedad de gestión (BMI, ASCAP, SAYCO...) y códigos (ISRC, ISWC, UPC)
ALTER TABLE works ADD COLUMN rights_label VARCHAR(120) NULL, ADD COLUMN rights_distributor VARCHAR(120) NULL, ADD COLUMN rights_society VARCHAR(80) NULL,
  ADD COLUMN rights_society_id VARCHAR(60) NULL, ADD COLUMN isrc VARCHAR(20) NULL, ADD COLUMN iswc VARCHAR(20) NULL, ADD COLUMN upc VARCHAR(20) NULL;
-- Valores del perfil: se copian a cada obra nueva
ALTER TABLE users ADD COLUMN rights_label VARCHAR(120) NULL, ADD COLUMN rights_distributor VARCHAR(120) NULL, ADD COLUMN rights_society VARCHAR(80) NULL, ADD COLUMN rights_society_id VARCHAR(60) NULL;
