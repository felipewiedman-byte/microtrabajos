-- Nuevo tipo de obra: evidencia digital (chats, correos, capturas)
ALTER TABLE works MODIFY type ENUM('musica','letra','libro','texto','imagen','logo','foto','diseno','video','guion','software','web','evidencia','otro') NOT NULL DEFAULT 'otro';
