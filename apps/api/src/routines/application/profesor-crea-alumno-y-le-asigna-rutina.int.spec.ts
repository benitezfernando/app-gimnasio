import { PrismaClient } from '@prisma/client';
import {
  ConexionPrisma,
  conectarPrisma,
  crearPGliteMigrado,
} from '../../test-support/base-de-prueba';
import { GYM, sembrarUsuariosYEjercicios } from '../../test-support/semillas';
import { PrismaService } from '../../shared-kernel/prisma.service';
import { Role } from '../../identity/domain/role';
import { CreateUserUseCase } from '../../identity/application/create-user.use-case';
import { PrismaUserRepository } from '../../identity/infrastructure/persistence/prisma-user.repository';
import { PrismaCarteraRepository } from '../../identity/infrastructure/persistence/prisma-cartera.repository';
import { PrismaExerciseRepository } from '../../exercise-catalog/infrastructure/persistence/prisma-exercise.repository';
import { PrismaRoutineInstanceRepository } from '../infrastructure/persistence/prisma-routine-instance.repository';
import { PrismaRoutineTemplateRepository } from '../infrastructure/persistence/prisma-routine-template.repository';
import { AssignRoutineToAlumnoUseCase } from './assign-routine-to-alumno.use-case';
import { GetAlumnoRutinaVigenteAsProfesorUseCase } from './get-alumno-rutina-vigente-as-profesor.use-case';

jest.setTimeout(60_000);

/**
 * Flujo real del profesor: da de alta un alumno (HU-02) y enseguida le arma
 * una rutina (HU-05), con los repositorios reales sobre la base en memoria.
 */
describe('profesor crea un alumno y le asigna una rutina (PGlite)', () => {
  let conexion: ConexionPrisma;
  let prisma: PrismaClient;

  const profesor = { id: 'prof-1', gymId: GYM, role: Role.PROFESOR };

  beforeAll(async () => {
    conexion = await conectarPrisma(await crearPGliteMigrado());
    prisma = conexion.prisma;
    await sembrarUsuariosYEjercicios(prisma);
  });

  afterAll(async () => {
    await conexion.cerrar();
  });

  it('el alumno queda en la cartera del profesor y se le puede guardar una rutina', async () => {
    const servicio = prisma as unknown as PrismaService;
    const userRepository = new PrismaUserRepository(servicio);
    const carteraRepository = new PrismaCarteraRepository(servicio);
    const instanceRepository = new PrismaRoutineInstanceRepository(servicio);
    const templateRepository = new PrismaRoutineTemplateRepository(servicio);
    const exerciseRepository = new PrismaExerciseRepository(servicio);
    const authProvider = {
      createAlumnoUser: async () => ({ authUserId: 'auth-nuevo-alumno' }),
    };

    const alumno = await new CreateUserUseCase(userRepository, authProvider as never).execute({
      role: Role.ALUMNO,
      nombre: 'Negro',
      apellido: 'Dalena',
      invocadoPor: profesor,
    });

    expect(await carteraRepository.existe('prof-1', alumno.id)).toBe(true);

    // Lo primero que carga la pantalla del alumno recién creado: sin rutina todavía.
    const vigenteDelAlumnoNuevo = await new GetAlumnoRutinaVigenteAsProfesorUseCase(
      instanceRepository,
      templateRepository,
      carteraRepository,
      userRepository,
      exerciseRepository,
    ).execute({ invocadoPor: profesor, alumnoId: alumno.id });
    expect(vigenteDelAlumnoNuevo).toBeNull();

    const rutina = await new AssignRoutineToAlumnoUseCase(
      instanceRepository,
      templateRepository,
      carteraRepository,
      userRepository,
      exerciseRepository,
    ).execute({
      invocadoPor: profesor,
      alumnoId: alumno.id,
      nombre: 'Mi rutina',
      dias: [
        {
          ejercicios: [
            { exerciseId: 'ex-1', orden: 1, series: 3, repeticiones: 10, peso: null, notas: null },
          ],
        },
      ],
    });

    expect(rutina.alumnoId).toBe(alumno.id);

    const vigente = await new GetAlumnoRutinaVigenteAsProfesorUseCase(
      instanceRepository,
      templateRepository,
      carteraRepository,
      userRepository,
      exerciseRepository,
    ).execute({ invocadoPor: profesor, alumnoId: alumno.id });

    expect(vigente?.nombre).toBe('Mi rutina');
  });
});
