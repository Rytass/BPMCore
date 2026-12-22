import 'reflect-metadata';
import { Get, Post } from '@nestjs/common';
import { METHOD_METADATA } from '@nestjs/common/constants';
import { Query, Resolver } from '@nestjs/graphql';
// The package root, so the registry holds every BPM resolver rather than the
// three this file names — which is what makes the count assertion meaningful.
import '../../index';
import { BPMAdminOnly } from './bpm-auth.authorization';
import { BPMAuthenticated } from './bpm-auth.decorators';
import { IdentityQueries } from '../identity/identity.queries';
import { OrganizationDirectoryQueries } from '../organization/organization-directory.queries';
import { OrganizationMutations } from '../organization/organization.mutations';
import { OrganizationQueries } from '../organization/organization.queries';
import {
  applyBPMResolverMetadata,
  BPMResolverAccessLevel,
  BPMResolverHandlerDescriptor,
  listBPMResolverHandlers,
} from './bpm-resolver-metadata';

const HOST_PERMISSION_KEY = 'host:permission';

/**
 * Stands in for a resolver that grew a private helper. The listing must offer
 * `listThings` and never `buildThingFilter`: a host turns this listing into
 * permission rules, and a helper appearing there is a rule for a GraphQL field
 * that does not exist.
 */
@Resolver()
@BPMAdminOnly()
class ProbeResolver {
  @Query(() => String)
  listThings(): string {
    return this.buildThingFilter();
  }

  buildThingFilter(): string {
    return '';
  }
}

/**
 * Stands in for a REST controller. `uploadFile` (`@Post`) and `readFile`
 * (`@Get`, whose `RequestMethod.GET` is `0`) are guarded; `openFile` is a
 * route with no BPM decorator, like `downloadAttachment`, and has no
 * registered access, so it must stay out of the listing.
 */
class ProbeController {
  @Post('probe-upload')
  @BPMAuthenticated()
  uploadFile(): string {
    return '';
  }

  @Get('probe-read')
  @BPMAuthenticated()
  readFile(): string {
    return '';
  }

  @Get('probe-open')
  openFile(): string {
    return '';
  }

  @BPMAuthenticated()
  notARoute(): string {
    return '';
  }
}

describe('BPM resolver metadata', () => {
  it('lists every guarded BPM handler with the authority BPM requires', (): void => {
    const handlers = listBPMResolverHandlers();
    const find = (
      resolverName: string,
      methodName: string,
    ): BPMResolverHandlerDescriptor | undefined =>
      handlers.find(
        (handler): boolean =>
          handler.resolverName === resolverName &&
          handler.methodName === methodName,
      );

    // The three organization reads the designer pages load sit in their own
    // `@BPMDesignerOnly()` class...
    expect(find('OrganizationDirectoryQueries', 'orgUnits')?.access).toBe(
      'designer',
    );
    // ...and every other organization read stays administrator-only.
    expect(find('OrganizationQueries', 'orgUnit')?.access).toBe('admin');
    expect(find('OrganizationQueries', 'managerResolutions')?.access).toBe(
      'admin',
    );
    expect(find('OrganizationMutations', 'deletePosition')?.access).toBe(
      'admin',
    );
    // Class-level `@BPMAuthenticated()` with a method-level `@BPMAdminOnly()`
    // override: the narrower method decorator has to win.
    expect(find('WorkflowEngineQueries', 'inboxTasks')?.access).toBe(
      'authenticated',
    );
    expect(
      find('WorkflowEngineQueries', 'inactiveMembersWithOpenTasks')?.access,
    ).toBe('admin');
    // Taking back one's own approval is the signer's act, not an
    // administrator's: a host that maps this listing to permission rules must
    // not be told to gate it behind the admin tier.
    expect(find('WorkflowEngineMutations', 'recallTaskApproval')?.access).toBe(
      'authenticated',
    );
    expect(find('WorkflowEngineQueries', 'recallableTaskId')?.access).toBe(
      'authenticated',
    );
    // Taking back one's own case is the initiator's act, like a withdrawal.
    expect(
      find('WorkflowEngineMutations', 'recallApprovalInstance')?.access,
    ).toBe('authenticated');
    expect(
      find('WorkflowEngineQueries', 'canRecallApprovalInstance')?.access,
    ).toBe('authenticated');
    // Looking up add-signer candidates is a signer's act on one task (the
    // service judges who holds a turn), so it must not read as admin-only.
    expect(find('WorkflowEngineQueries', 'adhocTargetCandidates')?.access).toBe(
      'authenticated',
    );
    expect(
      find('WorkflowEngineQueries', 'adhocTargetPositionOptions')?.access,
    ).toBe('authenticated');

    // A filter that stopped matching would leave this near zero, and a host
    // would silently get a permission map covering nothing.
    expect(handlers.length).toBeGreaterThan(100);

    expect(find('ProbeResolver', 'listThings')?.access).toBe('admin');
    expect(find('ProbeResolver', 'buildThingFilter')).toBeUndefined();
  });

  it('lists guarded REST handlers, including a GET whose method value is 0', (): void => {
    const handlers = listBPMResolverHandlers();
    const names = handlers
      .filter((handler): boolean => handler.resolverName === 'ProbeController')
      .map((handler): string => handler.methodName);

    // `@Get` stores `RequestMethod.GET`, which is 0: a truthiness test would
    // have dropped it.
    expect(
      Reflect.getMetadata(METHOD_METADATA, ProbeController.prototype.readFile),
    ).toBe(0);
    expect(names).toEqual(expect.arrayContaining(['uploadFile', 'readFile']));
    expect(
      handlers.find(
        (handler): boolean =>
          handler.resolverName === 'ProbeController' &&
          handler.methodName === 'uploadFile',
      )?.access,
    ).toBe('authenticated');
    // A route without a BPM decorator has no registered access, and a guarded
    // method that is not a route is not a handler at all.
    expect(names).not.toContain('openFile');
    expect(names).not.toContain('notARoute');
  });

  it('stamps host metadata onto guarded REST handlers and leaves unguarded ones alone', (): void => {
    const restKey = 'host:rest-permission';

    applyBPMResolverMetadata(({ access }) => ({ [restKey]: access }));

    expect(
      Reflect.getMetadata(restKey, ProbeController.prototype.uploadFile),
    ).toBe('authenticated');
    expect(
      Reflect.getMetadata(restKey, ProbeController.prototype.readFile),
    ).toBe('authenticated');
    expect(
      Reflect.getMetadata(restKey, ProbeController.prototype.openFile),
    ).toBeUndefined();
    expect(
      Reflect.getMetadata(restKey, ProbeController.prototype.notARoute),
    ).toBeUndefined();
  });

  it('stamps host metadata onto the prototype method a guard receives', (): void => {
    // The lookup table the README shows a host.
    const hostPermissions: Readonly<
      Record<BPMResolverAccessLevel, readonly string[]>
    > = {
      admin: ['bpm:admin'],
      authenticated: ['bpm:use'],
      designer: ['bpm:design'],
    };

    applyBPMResolverMetadata(({ access }) => ({
      [HOST_PERMISSION_KEY]: hostPermissions[access],
    }));

    // `context.getHandler()` hands a guard exactly this function, so this is
    // where a host's `Reflector.get` looks.
    expect(
      Reflect.getMetadata(
        HOST_PERMISSION_KEY,
        OrganizationQueries.prototype.orgUnit,
      ),
    ).toEqual(['bpm:admin']);
    // A designer-level read gets the host's designer permission, so a
    // designer who is not an administrator passes the host guard as well.
    expect(
      Reflect.getMetadata(
        HOST_PERMISSION_KEY,
        OrganizationDirectoryQueries.prototype.orgUnits,
      ),
    ).toEqual(['bpm:design']);
    expect(
      Reflect.getMetadata(
        HOST_PERMISSION_KEY,
        OrganizationMutations.prototype.createOrgUnit,
      ),
    ).toEqual(['bpm:admin']);
    expect(
      Reflect.getMetadata(
        HOST_PERMISSION_KEY,
        IdentityQueries.prototype.member,
      ),
    ).toEqual(['bpm:use']);
  });

  it('leaves a handler alone when the factory returns nothing for it', (): void => {
    const untouchedKey = 'host:skipped';

    applyBPMResolverMetadata(({ methodName }) =>
      methodName === 'orgUnits' ? { [untouchedKey]: 'stamped' } : null,
    );

    expect(
      Reflect.getMetadata(
        untouchedKey,
        OrganizationDirectoryQueries.prototype.orgUnits,
      ),
    ).toBe('stamped');
    expect(
      Reflect.getMetadata(
        untouchedKey,
        OrganizationDirectoryQueries.prototype.positions,
      ),
    ).toBeUndefined();
  });
});
