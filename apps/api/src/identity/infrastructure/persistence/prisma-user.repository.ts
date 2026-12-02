import { Injectable } from '@nestjs/common';
import { Prisma, Role as PrismaRole } from '@prisma/client';
import { PrismaService } from '../../../shared-kernel/prisma.service';
import { UserRecord, UserRepositoryPort } from '../../application/ports/user-repository.port';
import { Role } from '../../domain/role';
import { DuplicateUsernameError } from '../../application/errors/duplicate-username.error';

interface PrismaUserRow {
  id: string;
  authUserId: string;
  gymId: string | null;
  username: string;
  nombre: string;
  role: PrismaRole;
  activo: boolean;
}

@Injectable()
export class PrismaUserRepository implements UserRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async findByAuthUserId(authUserId: string): Promise<UserRecord | null> {
    const user = await this.prisma.user.findUnique({ where: { authUserId } });
    return user ? this.toRecord(user) : null;
  }

  async findByGymIdAndUsername(gymId: string, username: string): Promise<UserRecord | null> {
    const user = await this.prisma.user.findUnique({
      where: { gymId_username: { gymId, username } },
    });
    return user ? this.toRecord(user) : null;
  }

  async findByGymId(
    gymId: string,
    role?: Role,
    opciones?: { conProfesores?: boolean },
  ): Promise<UserRecord[]> {
    const where = { gymId, ...(role ? { role: role as unknown as PrismaRole } : {}) };
    const orderBy = { nombre: 'asc' as const };
    if (!opciones?.conProfesores) {
      const users = await this.prisma.user.findMany({ where, orderBy });
      return users.map((u) => this.toRecord(u));
    }
    const users = await this.prisma.user.findMany({
      where,
      orderBy,
      include: {
        profesoresAsignados: {
          select: { profesor: { select: { id: true, nombre: true } } },
          orderBy: { profesor: { nombre: 'asc' } },
        },
      },
    });
    return users.map((u) => ({
      ...this.toRecord(u),
      profesores: u.profesoresAsignados.map((v) => v.profesor),
    }));
  }

  async findById(id: string): Promise<UserRecord | null> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    return user ? this.toRecord(user) : null;
  }

  async deactivate(id: string): Promise<UserRecord> {
    const user = await this.prisma.user.update({ where: { id }, data: { activo: false } });
    return this.toRecord(user);
  }

  async reactivate(id: string): Promise<UserRecord> {
    const user = await this.prisma.user.update({ where: { id }, data: { activo: true } });
    return this.toRecord(user);
  }

  async create(
    data: {
      gymId: string | null;
      authUserId: string;
      username: string;
      nombre: string;
      role: Role;
    },
    vinculoCartera?: { profesorId: string },
  ): Promise<UserRecord> {
    try {
      const user = await this.prisma.$transaction(async (tx) => {
        const creado = await tx.user.create({
          data: {
            gymId: data.gymId,
            authUserId: data.authUserId,
            username: data.username,
            nombre: data.nombre,
            // Los valores de `Role` (dominio) y `PrismaRole` son idénticos por
            // diseño (ver identity/domain/role.ts) — cast explícito documentado.
            role: data.role as unknown as PrismaRole,
          },
        });

        if (vinculoCartera) {
          // `vinculoCartera` solo se pasa al crear un ALUMNO (ver
          // CreateUserUseCase), que siempre tiene un gymId real —
          // `ProfesorAlumno.gymId` no es nullable en el schema.
          await tx.profesorAlumno.create({
            data: {
              gymId: data.gymId as string,
              profesorId: vinculoCartera.profesorId,
              alumnoId: creado.id,
            },
          });
        }

        return creado;
      });
      return this.toRecord(user);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new DuplicateUsernameError(data.username, data.gymId);
      }
      throw error;
    }
  }

  async updateNombre(id: string, nombre: string): Promise<UserRecord> {
    const user = await this.prisma.user.update({ where: { id }, data: { nombre } });
    return this.toRecord(user);
  }

  private toRecord(user: PrismaUserRow): UserRecord {
    return {
      id: user.id,
      authUserId: user.authUserId,
      gymId: user.gymId,
      username: user.username,
      nombre: user.nombre,
      role: user.role as unknown as Role,
      activo: user.activo,
    };
  }
}
