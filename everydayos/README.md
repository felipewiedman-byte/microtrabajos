# EVERYDAY OS

Tu vida organizada en un solo lugar — módulo inicial (núcleo real, sin datos inventados).

Módulos construidos por ahora:
- **Mi vida** (`/dashboard`): resumen del día con tareas, eventos y finanzas reales.
- **Tareas** (`/tareas`): lista de pendientes con prioridad, área y fecha límite.
- **Calendario** (`/calendario`): eventos y citas.
- **Finanzas** (`/finanzas`): ingresos/gastos y balance mensual.

## Instalación local

```bash
npm install
cp .env.example .env   # y edita las credenciales de tu base de datos
mysql -u root -p < schema.sql
npm start
```

## Próximos módulos (uno a la vez, cada uno probado antes de pasar al siguiente)

Salud y bienestar, Fitness, Alimentación, Hábitos, Estudios, Trabajo/carrera, Familia/hogar,
Relaciones, Viajes, Vehículos, Mascotas, Entretenimiento, Objetivos personales, Documentos,
Asistente IA.
