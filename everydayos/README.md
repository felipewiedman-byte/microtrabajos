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

## Panel de administración (app aparte)

Vive en `admin/`, es un servidor Express independiente (otro puerto, otra sesión de
login) que comparte la misma base de datos. Permite administrar marca (logo,
favicon), SEO (título, descripción, palabras clave, imagen), las keys de Mercado
Pago y PayPal, y el catálogo de productos que se vende/regala en `/tienda`
dentro de NEXORA (ventas y compras quedan registradas en las tablas `orders` y
`purchases`).

```bash
npm run start:admin   # usa el mismo .env (DB_*) + ADMIN_PORT (por defecto 3101)
```

La primera vez que se abre (`/`) pide crear el primer administrador. En
producción se corre como un proceso pm2 aparte, ej. `pm2 start admin/server.js
--name nexora-admin --env ADMIN_PORT=3101`, detrás de un subdominio propio
(por ejemplo `admin.tudominio.com`) para que no sea accesible desde la web
pública de NEXORA.

## Próximos módulos (uno a la vez, cada uno probado antes de pasar al siguiente)

Salud y bienestar, Fitness, Alimentación, Hábitos, Estudios, Trabajo/carrera, Familia/hogar,
Relaciones, Viajes, Vehículos, Mascotas, Entretenimiento, Objetivos personales, Documentos,
Asistente IA.
