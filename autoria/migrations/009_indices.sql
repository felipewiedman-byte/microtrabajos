-- Índices que faltaban: el panel y el paquete de evidencia consultaban audit_log recorriendo toda la tabla
ALTER TABLE audit_log ADD INDEX idx_audit_user_action (user_id, action), ADD INDEX idx_audit_created (created_at);
ALTER TABLE registrations ADD INDEX idx_reg_anchor (anchor_status, anchor_at), ADD INDEX idx_reg_user_date (user_id, registered_at);
ALTER TABLE users ADD INDEX idx_users_plan_until (plan_until);
