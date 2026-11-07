import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY, OrganizationRole } from '../decorators/roles.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    // 1. Get the required roles for this specific route or controller
    const requiredRoles = this.reflector.getAllAndOverride<OrganizationRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    // 2. If the route doesn't have the @Roles() decorator, allow access
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    // 3. Extract the request object
    const request = context.switchToHttp().getRequest();
    
    // 4. The OrganizationMembershipGuard MUST run before this guard to populate request.membership
    const membership = request.membership;

    if (!membership || !membership.role) {
      throw new ForbiddenException('Access Denied: No active organization role found for this user.');
    }

    // 5. Check if the user's role is in the list of required roles
    const hasRole = requiredRoles.includes(membership.role as OrganizationRole);
    if (!hasRole) {
      throw new ForbiddenException(`Access Denied: This action requires one of the following roles: ${requiredRoles.join(', ')}`);
    }

    return true;
  }
}