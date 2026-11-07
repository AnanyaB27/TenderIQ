import { SetMetadata } from '@nestjs/common';

export enum OrganizationRole {
  OWNER = 'OWNER',
  BID_MANAGER = 'BID_MANAGER',
  VIEWER = 'VIEWER',
}

export const ROLES_KEY = 'roles';
export const Roles = (...roles: OrganizationRole[]) => SetMetadata(ROLES_KEY, roles);