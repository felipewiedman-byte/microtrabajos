-- Foto de perfil privada: avatar_v es la versión de la imagen (NULL = sin foto, se usa la inicial)
ALTER TABLE users ADD COLUMN avatar_v INT NULL;
