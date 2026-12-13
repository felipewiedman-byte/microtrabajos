-- Notas mensuales del panel "Ingresos y costos" (Administración → Finanzas).
CREATE TABLE IF NOT EXISTS finanzas_mes (
  mes CHAR(7) NOT NULL PRIMARY KEY,
  retencion_cop DECIMAL(14,2) NOT NULL DEFAULT 0,
  comision_real_cop DECIMAL(14,2) NULL,
  otros_gastos_cop DECIMAL(14,2) NOT NULL DEFAULT 0,
  nota VARCHAR(500) NOT NULL DEFAULT '',
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
