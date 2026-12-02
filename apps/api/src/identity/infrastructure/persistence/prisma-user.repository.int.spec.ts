import { PrismaClient } from '@prisma/client';
import {
  ConexionPrisma,
  conectarPrisma,
  crearPGliteMigrado,
} from '../../../test-support/base-de-prueba';
import { GYM, sembrarUsuariosYEjercicios } from '../../../test-support/semillas';
import { PrismaService } from '../../../shared-kernel/prisma.service';
import { PrismaUserRepository } from './prisma-user.repository';

jest.setTimeout(60_000);

describe('PrismaUserRepository.findByGymId con profesores (PGlite)', () => {
  let conexion: ConexionPrisma;
  let prisma: PrismaClient;
  let repo: PrismaUserRepository;

  beforeAll(async () => {
    conexion = await conectarPrisma(await crearPGliteMigrado());
    prisma = conexion.prisma;
    repo = new PrismaUserRepository(prisma as unknown as PrismaService);
    await sembrarUsuariosYEjercicios(prisma);
    await prisma.profesorAlumno.createMany({
      data: [
        { gymId: GYM, profesorId: 'prof-2', alumnoId: 'alum-1' },
        { gymId: GYM, profesorId: 'prof-1', alumnoId: 'alum-1' },
      ],
    });
  });

  afterAll(async () => {
    await conexion.cerrar();
  });

  it('con conProfesores trae los de cada alumno ordenados por nombre', async () => {
    const usuarios = await repo.findByGymId(GYM, undefined, { conProfesores: true });
    const alum1 = usuarios.find((u) => u.id === 'alum-1');
    const alum2 = usuarios.find((u) => u.id === 'alum-2');
    expect(alum1?.profesores).toEqual([
      { id: 'prof-1', nombre: 'Profe 1' },
      { id: 'prof-2', nombre: 'Profe 2' },
    ]);
    expect(alum2?.profesores).toEqual([]);
  });

  it('sin la opción no agrega el campo profesores', async () => {
    const usuarios = await repo.findByGymId(GYM);
    expect(usuarios.every((u) => u.profesores === undefined)).toBe(true);
  });
});
