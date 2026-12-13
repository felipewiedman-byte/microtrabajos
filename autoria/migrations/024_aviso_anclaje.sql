-- Aviso de anclaje en Bitcoin agrupado: 0 = por avisar, 1 = avisado o no aplica (las filas existentes quedan en 1: no se manda nada retroactivo)
ALTER TABLE registrations ADD COLUMN anchor_mail TINYINT NOT NULL DEFAULT 1;
