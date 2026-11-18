import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard';
import { OrganizationRole } from '../decorators/roles.decorator';

describe('RolesGuard Security Checks', () => {
  let guard: RolesGuard;
  let reflector: Reflector;

  beforeEach(() => {
    reflector = new Reflector();
    guard = new RolesGuard(reflector);
  });

  const mockExecutionContext = (membership?: { role?: OrganizationRole }): ExecutionContext => {
    return {
      getHandler: jest.fn(),
      getClass: jest.fn(),
      switchToHttp: () => ({
        getRequest: () => ({
          membership,
        }),
      }),
    } as unknown as ExecutionContext;
  };

  it('should allow access if the route is public (no @Roles required)', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
    const context = mockExecutionContext();
    
    expect(guard.canActivate(context)).toBe(true);
  });

  it('should throw ForbiddenException if the user has no active organisation membership', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([OrganizationRole.OWNER]);
    const context = mockExecutionContext(undefined); // Missing membership object
    
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
    expect(() => guard.canActivate(context)).toThrow('Access Denied: No active organization role found for this user.');
  });

  it('should throw ForbiddenException if the user has insufficient privileges (e.g., VIEWER trying to delete)', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([OrganizationRole.OWNER]);
    const context = mockExecutionContext({ role: OrganizationRole.VIEWER });
    
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
    expect(() => guard.canActivate(context)).toThrow('Access Denied: This action requires one of the following roles: OWNER');
  });

  it('should allow access if the user possesses one of the explicitly required roles', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([OrganizationRole.OWNER, OrganizationRole.BID_MANAGER]);
    const context = mockExecutionContext({ role: OrganizationRole.BID_MANAGER });
    
    expect(guard.canActivate(context)).toBe(true);
  });
});