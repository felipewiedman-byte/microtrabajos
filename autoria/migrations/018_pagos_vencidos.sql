-- Pagos que se quedaron en "pendiente" (checkout abandonado) pasan a "vencido" a los 3 días
ALTER TABLE payments MODIFY status ENUM('pendiente','aprobado','rechazado','vencido') NOT NULL DEFAULT 'pendiente';
UPDATE payments SET status='vencido' WHERE status='pendiente' AND created_at < (UTC_TIMESTAMP() - INTERVAL 3 DAY);
