import { UserRecord } from '../../application/ports/user-repository.port';

export interface UserResponse {
  id: string;
  gymId: string | null;
  username: string;
  nombre: string;
  role: UserRecord['role'];
  activo: boolean;
  profesores?: Array<{ id: string; nombre: string }>;
}

export function toUserResponse(user: UserRecord): UserResponse {
  return {
    id: user.id,
    gymId: user.gymId,
    username: user.username,
    nombre: user.nombre,
    role: user.role,
    activo: user.activo,
    ...(user.profesores ? { profesores: user.profesores } : {}),
  };
}
