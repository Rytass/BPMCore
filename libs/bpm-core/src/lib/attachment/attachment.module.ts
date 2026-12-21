import {
  DynamicModule,
  Global,
  InjectionToken,
  MiddlewareConsumer,
  Module,
  ModuleMetadata,
  NestModule,
  Provider,
  RequestMethod,
} from '@nestjs/common';
import { PATH_METADATA } from '@nestjs/common/constants';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MembershipEntity } from '../organization/membership.entity';
import { ApprovalTemplateVersionEntity } from '../template/approval-template-version.entity';
import { ApprovalTemplateEntity } from '../template/approval-template.entity';
import { ApprovalInstanceEntity } from '../workflow-engine/approval-instance.entity';
import { TaskCandidateEntity } from '../workflow-engine/task-candidate.entity';
import { TaskDecisionEntity } from '../workflow-engine/task-decision.entity';
import { TaskEntity } from '../workflow-engine/task.entity';
import {
  ATTACHMENT_SUPPLEMENT_ROUTE,
  ATTACHMENT_UPLOAD_ROUTE,
  AttachmentController,
} from './attachment.controller';
import { AttachmentEntity } from './attachment.entity';
import { AttachmentMutations } from './attachment.mutations';
import { AttachmentQueries } from './attachment.queries';
import { attachmentStorageProvider } from './attachment-storage.provider';
import { AttachmentStorage } from './attachment-storage.token';
import { ApprovalInstanceAttachmentFields } from './approval-instance-attachment.fields';
import { AttachmentSupplementEligibilityService } from './attachment-supplement-eligibility.service';
import {
  ATTACHMENT_UPLOAD_DISCARD_LIMITS,
  AttachmentUploadDiscardMiddleware,
  DEFAULT_ATTACHMENT_UPLOAD_DISCARD_LIMITS,
} from './attachment-upload-discard.middleware';
import { AttachmentService } from './attachment.service';
import {
  BPM_ATTACHMENT_OPTIONS,
  BPMResolvedAttachmentOptions,
  BPMRootAttachmentOptions,
  resolveAttachmentControllerPath,
  resolveBPMAttachmentOptions,
} from './attachment-options';

export interface AttachmentModuleOptions extends BPMRootAttachmentOptions {
  readonly imports?: ModuleMetadata['imports'];
  readonly storageProvider?: Provider<AttachmentStorage>;
}

export interface AttachmentModuleAsyncOptions extends Pick<
  ModuleMetadata,
  'imports'
> {
  /**
   * Controller mount path used by the BPM attachment endpoints.
   *
   * Set at module wiring time because Nest reads the controller path metadata
   * synchronously when the application starts. Async secrets cannot drive this
   * value; only static URL routing decisions should set it.
   *
   * Defaults to `/attachments`.
   */
  readonly attachmentRoutePrefix?: string | null;
  readonly inject?: readonly InjectionToken[];
  readonly storageProvider?: Provider<AttachmentStorage>;
  readonly useFactory: (
    ...args: readonly unknown[]
  ) => BPMRootAttachmentOptions | Promise<BPMRootAttachmentOptions>;
}

/**
 * Applies the resolved attachment route prefix to `AttachmentController`'s
 * Nest path metadata.
 *
 * Nest reads controller path metadata once at application bootstrap, so this
 * helper must run before Nest finalizes route registration. It is safe to call
 * multiple times within the same process as long as every BPM host agrees on
 * a single prefix.
 */
function applyAttachmentControllerPath(
  attachmentRoutePrefix: string | null | undefined,
): void {
  const controllerPath = resolveAttachmentControllerPath(attachmentRoutePrefix);

  Reflect.defineMetadata(PATH_METADATA, controllerPath, AttachmentController);
}

const ATTACHMENT_MODULE_IMPORTS = [
  TypeOrmModule.forFeature([
    ApprovalInstanceEntity,
    ApprovalTemplateEntity,
    ApprovalTemplateVersionEntity,
    AttachmentEntity,
    MembershipEntity,
    TaskCandidateEntity,
    TaskDecisionEntity,
    TaskEntity,
  ]),
];

const ATTACHMENT_MODULE_CONTROLLERS = [AttachmentController];
const ATTACHMENT_MODULE_PROVIDERS = [
  ApprovalInstanceAttachmentFields,
  AttachmentMutations,
  AttachmentQueries,
  AttachmentService,
  AttachmentSupplementEligibilityService,
  AttachmentUploadDiscardMiddleware,
  {
    provide: ATTACHMENT_UPLOAD_DISCARD_LIMITS,
    useValue: DEFAULT_ATTACHMENT_UPLOAD_DISCARD_LIMITS,
  },
];
const ATTACHMENT_MODULE_EXPORTS = [
  AttachmentService,
  AttachmentSupplementEligibilityService,
];

@Global()
@Module({
  imports: ATTACHMENT_MODULE_IMPORTS,
  controllers: ATTACHMENT_MODULE_CONTROLLERS,
  providers: [
    ...ATTACHMENT_MODULE_PROVIDERS,
    attachmentStorageProvider,
    createAttachmentOptionsProvider(),
  ],
  exports: ATTACHMENT_MODULE_EXPORTS,
})
export class AttachmentModule implements NestModule {
  /**
   * Caps what a refused streaming upload may still send (ADR 31 §1.4).
   *
   * Bound to the two POST routes by path rather than with
   * `forRoutes(AttachmentController)`: the controller form would also run the
   * middleware on the signed-URL download and need a method and path check of
   * its own. The path is read from the controller's own path metadata, which
   * `forRoot` / `forRootAsync` wrote from `attachmentRoutePrefix` — the same
   * value Nest mounts the routes with — and Nest adds the host's global prefix.
   */
  configure(consumer: MiddlewareConsumer): void {
    const controllerPath = String(
      Reflect.getMetadata(PATH_METADATA, AttachmentController) ?? '',
    ).replace(/^\/+|\/+$/g, '');
    const routePath = (route: string): string =>
      controllerPath ? `${controllerPath}/${route}` : route;

    consumer.apply(AttachmentUploadDiscardMiddleware).forRoutes(
      { method: RequestMethod.POST, path: routePath(ATTACHMENT_UPLOAD_ROUTE) },
      {
        method: RequestMethod.POST,
        path: routePath(ATTACHMENT_SUPPLEMENT_ROUTE),
      },
    );
  }

  static forRoot(options: AttachmentModuleOptions = {}): DynamicModule {
    applyAttachmentControllerPath(options.attachmentRoutePrefix);

    return {
      controllers: ATTACHMENT_MODULE_CONTROLLERS,
      exports: ATTACHMENT_MODULE_EXPORTS,
      imports: [...(options.imports ?? []), ...ATTACHMENT_MODULE_IMPORTS],
      module: AttachmentModule,
      providers: [
        ...ATTACHMENT_MODULE_PROVIDERS,
        options.storageProvider ?? attachmentStorageProvider,
        createAttachmentOptionsProvider(options),
      ],
    };
  }

  static forRootAsync(options: AttachmentModuleAsyncOptions): DynamicModule {
    applyAttachmentControllerPath(options.attachmentRoutePrefix);

    return {
      controllers: ATTACHMENT_MODULE_CONTROLLERS,
      exports: ATTACHMENT_MODULE_EXPORTS,
      imports: [...(options.imports ?? []), ...ATTACHMENT_MODULE_IMPORTS],
      module: AttachmentModule,
      providers: [
        ...ATTACHMENT_MODULE_PROVIDERS,
        options.storageProvider ?? attachmentStorageProvider,
        {
          inject: [...(options.inject ?? [])],
          provide: BPM_ATTACHMENT_OPTIONS,
          useFactory: async (
            ...args: readonly unknown[]
          ): Promise<ReturnType<typeof resolveBPMAttachmentOptions>> =>
            resolveBPMAttachmentOptions(await options.useFactory(...args)),
        },
      ],
    };
  }
}

/**
 * Resolves the attachment options lazily.
 *
 * A `useValue` here would run `resolveBPMAttachmentOptions` while the `@Module`
 * decorator argument above is being evaluated — that is, when this file is
 * *imported*. The production secret check would then fire at `require()` time,
 * before any host could pass a secret through `forRoot` / `forRootAsync`, and
 * even for a host that never mounts attachments at all. That is exactly what
 * made 0.13.2 impossible to load under `NODE_ENV=production`.
 *
 * As a factory the check happens when Nest instantiates the provider, i.e. at
 * application bootstrap — still fail-fast, but after the host has had its say.
 * When `forRoot` / `forRootAsync` registers the same token, this provider is
 * replaced and never instantiated.
 */
function createAttachmentOptionsProvider(
  options: BPMRootAttachmentOptions = {},
): Provider {
  return {
    provide: BPM_ATTACHMENT_OPTIONS,
    useFactory: (): BPMResolvedAttachmentOptions =>
      resolveBPMAttachmentOptions(options),
  };
}
