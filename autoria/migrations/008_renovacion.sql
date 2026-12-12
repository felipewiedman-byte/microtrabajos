-- Aviso de vencimiento del plan: guarda para qué fecha de vencimiento ya se avisó (no se repite)
ALTER TABLE users ADD COLUMN renew_notice_for DATETIME NULL;
ALTER TABLE payments ADD INDEX idx_pay_status (status, created_at);
