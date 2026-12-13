-- Aviso por correo cuando termina una importación grande de un feed
ALTER TABLE rss_feeds ADD COLUMN avisar TINYINT(1) NOT NULL DEFAULT 0;
