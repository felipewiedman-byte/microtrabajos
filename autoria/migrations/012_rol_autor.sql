-- Rol del autor: qué es la persona en la obra (compositor, letrista, cantante, ilustrador...). Se guarda en el perfil y en cada obra.
ALTER TABLE users ADD COLUMN author_role VARCHAR(80) NULL;
ALTER TABLE works ADD COLUMN author_role VARCHAR(80) NULL;
