import { PGlite } from '@electric-sql/pglite';
import { crearPGliteMigrado } from './base-de-prueba';

jest.setTimeout(60_000);

/**
 * Supabase expone cada tabla de `public` por PostgREST con la clave `anon`
 * (pública por diseño). Sin RLS, cualquiera con la URL del proyecto puede
 * leer, editar y borrar la tabla sin pasar por NestJS. Cada migración que
 * crea una tabla tiene que activar RLS (deny-all, sin políticas; Prisma
 * conecta con un rol que la ignora). Se omitió una vez, en `ExerciseAlias`
 * (aviso de Supabase del 2026-11-08): este test lo hace imposible.
 */
describe('RLS en el schema public', () => {
  let db: PGlite;

  beforeAll(async () => {
    db = await crearPGliteMigrado();
  });

  afterAll(async () => {
    await db.close();
  });

  it('todas las tablas tienen RLS activado después de aplicar las migraciones', async () => {
    const { rows } = await db.query<{ tablename: string }>(
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND NOT rowsecurity ORDER BY tablename`,
    );

    expect(rows.map((fila) => fila.tablename)).toEqual([]);
  });

  it('no hay políticas: deny-all para los roles de PostgREST', async () => {
    const { rows } = await db.query(`SELECT 1 FROM pg_policies WHERE schemaname = 'public'`);

    expect(rows).toEqual([]);
  });
});
