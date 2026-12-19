import fs from "node:fs";
import process from "node:process";
import pg from "pg";
import { products } from "../src/nonitas/menu.ts";

const { Client } = pg;
const project = 'ocmwzvrtouzcdshzwxci';
const localEnv = new URL('../.env', import.meta.url);
if (fs.existsSync(localEnv)) process.loadEnvFile(localEnv);
const connectionString = process.env.SUPABASE_DB_URL?.trim();
let connection;
try { connection = new URL(connectionString); } catch { /* Validate without printing secrets. */ }
const pooler = connection?.hostname === 'aws-1-us-west-2.pooler.supabase.com'
  && connection.username === `postgres.${project}`;
const direct = connection?.hostname === `db.${project}.supabase.co`
  && connection.username === 'postgres';
if (connection?.protocol !== 'postgresql:' || !(pooler || direct)
    || connection.pathname !== '/postgres' || !connection.password
    || decodeURIComponent(connection.password).includes('YOUR-DATABASE-PASSWORD')) {
  console.error('Configura SUPABASE_DB_URL para el proyecto Supabase de Nonitas Panda.');
  process.exit(1);
}
for (const key of [...connection.searchParams.keys()]) {
  if (key.startsWith('ssl')) connection.searchParams.delete(key);
}

const sql = fs.readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8');
const client = new Client({
  connectionString: connection.toString(),
  ssl: {
    ca: fs.readFileSync(new URL('../supabase/prod-ca-2021.crt', import.meta.url), 'utf8'),
    rejectUnauthorized: true,
  },
  connectionTimeoutMillis: 15000,
});
try {
  await client.connect();
  const { rows: existing } = await client.query(`
    select tablename from pg_tables where schemaname = 'public'
    and tablename in ('catalog_items', 'inventory_items', 'orders', 'contacts', 'admin_emails', 'reviews', 'nonitas_catalog_keys')
  `);
  if (existing.length) {
    throw new Error("Esta base ya tiene tablas de la aplicacion. Usa una migracion para actualizarla; no repitas la instalacion inicial.");
  }
  await client.query("begin");
  await client.query(sql);
  await client.query(fs.readFileSync(new URL('../supabase/operations.sql', import.meta.url), 'utf8'));
  await client.query(fs.readFileSync(new URL('../supabase/migrations/20261111_pay_later.sql', import.meta.url), 'utf8'));
  await client.query(fs.readFileSync(new URL('../supabase/migrations/20261111_order_total_guard.sql', import.meta.url), 'utf8'));
  await client.query(fs.readFileSync(new URL('../supabase/migrations/20261114_catalog_images.sql', import.meta.url), 'utf8'));
  await client.query(fs.readFileSync(new URL('../supabase/migrations/20261114_admin_statistics.sql', import.meta.url), 'utf8'));
  await client.query(fs.readFileSync(new URL('../supabase/migrations/20261114_realtime_notifications.sql', import.meta.url), 'utf8'));
  await client.query(fs.readFileSync(new URL('../supabase/migrations/20261121_unificar_productos.sql', import.meta.url), 'utf8').replace(/^begin;|commit;$/gim, ''));
  await client.query(fs.readFileSync(new URL('../supabase/migrations/20261121_crear_producto.sql', import.meta.url), 'utf8'));
  await client.query(fs.readFileSync(new URL('../supabase/migrations/20261121_cinco_mesas.sql', import.meta.url), 'utf8'));
  await client.query(fs.readFileSync(new URL('../supabase/migrations/20261121_buscar_contactos.sql', import.meta.url), 'utf8'));
  await client.query(fs.readFileSync(new URL('../supabase/migrations/20261122_personal_historial.sql', import.meta.url), 'utf8'));
  await client.query(fs.readFileSync(new URL('../supabase/migrations/20261122_crear_acceso.sql', import.meta.url), 'utf8'));
  await client.query(fs.readFileSync(new URL('../supabase/migrations/20261122_turnos_mesas.sql', import.meta.url), 'utf8'));
  await client.query(fs.readFileSync(new URL('../supabase/migrations/20261122_gestion_usuarios.sql', import.meta.url), 'utf8'));
  await client.query(fs.readFileSync(new URL('../supabase/migrations/20261122_saludo_personal.sql', import.meta.url), 'utf8'));
  await client.query(fs.readFileSync(new URL('../supabase/migrations/20261122_agregar_cuenta_mesa.sql', import.meta.url), 'utf8'));
  await client.query(fs.readFileSync(new URL('../supabase/migrations/20261122_barrios_domicilio.sql', import.meta.url), 'utf8'));
  await client.query(fs.readFileSync(new URL("../supabase/migrations/20261123_breb.sql", import.meta.url), "utf8"));
  await client.query(fs.readFileSync(new URL("../supabase/migrations/20261125_inventario_barras.sql", import.meta.url), "utf8"));
  await client.query(fs.readFileSync(new URL("../supabase/migrations/20261125_numeros_pedido.sql", import.meta.url), "utf8"));
  await client.query(fs.readFileSync(new URL("../supabase/migrations/20261125_configurar_presentaciones.sql", import.meta.url), "utf8"));
  await client.query(fs.readFileSync(new URL("../supabase/migrations/20261121_editar_inventario.sql", import.meta.url), "utf8"));
  await client.query(fs.readFileSync(new URL("../supabase/migrations/20261125_productos_unificados.sql", import.meta.url), "utf8"));
  await client.query(fs.readFileSync(new URL("../supabase/migrations/20261125_sabores_presentaciones.sql", import.meta.url), "utf8"));
  await client.query(fs.readFileSync(new URL('../supabase/migrations/20261218_nonitas.sql', import.meta.url), 'utf8'));
  await client.query(fs.readFileSync(new URL('../supabase/migrations/20261218_admin_operations.sql', import.meta.url), 'utf8'));
  await client.query(fs.readFileSync(new URL('../supabase/migrations/20261218_table_layout.sql', import.meta.url), 'utf8'));
  await client.query(fs.readFileSync(new URL('../supabase/migrations/20261219_mejoras_operacion.sql', import.meta.url), 'utf8').replace(/^begin;|commit;$/gim, ''));
  await client.query(fs.readFileSync(new URL('../supabase/migrations/20261219_reconocer_cliente.sql', import.meta.url), 'utf8').replace(/^begin;|commit;$/gim, ''));
  for (const [index, product] of products.entries()) {
    const { rows: [{ id }] } = await client.query(
      `insert into public.catalog_items (name, description, category, item_type, price, image_url, available)
       values ($1, $2, $3, 'carta', $4, $5, true) returning id`,
      [product.name, product.description, product.category, product.price, `/nonitas/carta/${product.photo}.webp`],
    );
    await client.query(
      'insert into public.nonitas_catalog_keys (product_id, sku, position) values ($1, $2, $3)',
      [id, product.photo, index],
    );
    await client.query(
      `update public.inventory_items set stock_tracked = false
       where id = (select inventory_item_id from public.catalog_inventory_requirements where catalog_item_id = $1)`,
      [id],
    );
  }
  await client.query('insert into public.admin_emails (email) values ($1) on conflict do nothing',
    ['nonitaspandaweb@gmail.com']);
  await client.query("commit");
  const result = await client.query(`
    select table_name
    from information_schema.tables
    where table_schema = 'public'
      and table_name in ('app_settings', 'catalog_items', 'daily_menus', 'contacts', 'orders')
    order by table_name
  `);
  console.log(`Esquema aplicado. Tablas verificadas: ${result.rows.map((row) => row.table_name).join(", ")}`);
  const verification = await client.query(`
    select (select count(*) from public.nonitas_catalog()) as products,
      exists(select 1 from auth.users u join public.admin_emails a on a.email = lower(u.email)
        where u.email_confirmed_at is not null) as admin_ready
  `);
  const { products: loaded, admin_ready: adminReady } = verification.rows[0];
  console.log(`Productos publicados: ${loaded}. Cuenta verificada en Supabase Auth: ${adminReady ? "sí" : "pendiente"}.`);
} catch (error) {
  await client.query("rollback").catch(() => {});
  console.error(`No se pudo aplicar el esquema: ${error.message}`);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
