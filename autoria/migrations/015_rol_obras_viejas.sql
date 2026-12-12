-- Las obras registradas antes de existir el campo "rol" heredan el rol del perfil del autor (solo si la obra no tiene uno).
-- El rol no forma parte de la huella ni de la cadena del registro, así que esto no altera ninguna prueba.
UPDATE works w JOIN users u ON u.id = w.user_id
   SET w.author_role = u.author_role
 WHERE (w.author_role IS NULL OR w.author_role = '') AND u.author_role IS NOT NULL AND u.author_role <> '';
