export type UserRole = 'ROLE_ADMIN' | 'ROLE_USER' |'ROLE_PROSPECTION' | 'ROLE_SUPER_ADMIN';

export interface UserRoleAssignment {
  id: number;
  name: UserRole;
}

export interface UserProfile {
  id: number;
  username: string;
  email: string;
  roles: UserRoleAssignment[];
  token: string;
}
    