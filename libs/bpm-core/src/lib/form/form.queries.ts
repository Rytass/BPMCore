import { Args, Int, Query, Resolver } from '@nestjs/graphql';
import { BPMAuthenticated } from '../bpm-auth';
import { FormDefinitionEntity } from './form-definition.entity';
import { FormDefinitionVersionEntity } from './form-definition-version.entity';
import { FormService } from './form.service';
import { LintFormSchemaInput } from './dto/form-definition.input';
import { FormDefinitionListStatusEnum } from './form.enums';
import { FormSchemaLintResultObject } from './form-schema-lint.object';

const INCLUDE_HOST_MANAGED_DESCRIPTION =
  'Also returns forms maintained by host code (hostManaged = true). Default false: they are left out. Not a lock: anyone who knows the id can still read or change them.';

@Resolver()
@BPMAuthenticated()
export class FormQueries {
  constructor(private readonly formService: FormService) {}

  @Query(() => [FormDefinitionEntity])
  async formDefinitions(
    @Args('page', { nullable: true, type: () => Int })
    page?: number | null,
    @Args('pageSize', { nullable: true, type: () => Int })
    pageSize?: number | null,
    @Args('status', {
      nullable: true,
      type: () => FormDefinitionListStatusEnum,
    })
    status?: FormDefinitionListStatusEnum | null,
    @Args('includeHostManaged', {
      description: INCLUDE_HOST_MANAGED_DESCRIPTION,
      nullable: true,
      type: () => Boolean,
    })
    includeHostManaged?: boolean | null,
  ): Promise<readonly FormDefinitionEntity[]> {
    return this.formService.listFormDefinitions({
      includeHostManaged: includeHostManaged ?? undefined,
      page: page ?? undefined,
      pageSize: pageSize ?? undefined,
      status: status ?? undefined,
    });
  }

  @Query(() => Int)
  async formDefinitionCount(
    @Args('status', {
      nullable: true,
      type: () => FormDefinitionListStatusEnum,
    })
    status?: FormDefinitionListStatusEnum | null,
    @Args('includeHostManaged', {
      description: INCLUDE_HOST_MANAGED_DESCRIPTION,
      nullable: true,
      type: () => Boolean,
    })
    includeHostManaged?: boolean | null,
  ): Promise<number> {
    return this.formService.countFormDefinitions(
      status ?? undefined,
      includeHostManaged ?? undefined,
    );
  }

  @Query(() => FormDefinitionEntity)
  async formDefinition(
    @Args('id', { type: () => String }) id: string,
  ): Promise<FormDefinitionEntity> {
    return this.formService.getFormDefinition(id);
  }

  @Query(() => [FormDefinitionVersionEntity])
  async formDefinitionVersions(
    @Args('formDefinitionId', { type: () => String }) formDefinitionId: string,
  ): Promise<readonly FormDefinitionVersionEntity[]> {
    return this.formService.listFormDefinitionVersions(formDefinitionId);
  }

  @Query(() => [FormDefinitionVersionEntity], {
    description:
      'Every version of these forms, newest first, up to 100 forms. An unknown form is left out.',
  })
  async formDefinitionVersionsByDefinitionIds(
    @Args('formDefinitionIds', { type: () => [String] })
    formDefinitionIds: readonly string[],
  ): Promise<readonly FormDefinitionVersionEntity[]> {
    return this.formService.listFormDefinitionVersionsByDefinitionIds(
      formDefinitionIds,
    );
  }

  @Query(() => FormDefinitionVersionEntity)
  async formDefinitionVersion(
    @Args('id', { type: () => String }) id: string,
  ): Promise<FormDefinitionVersionEntity> {
    return this.formService.getFormDefinitionVersion(id);
  }

  @Query(() => FormSchemaLintResultObject)
  lintFormSchema(
    @Args('input') input: LintFormSchemaInput,
  ): FormSchemaLintResultObject {
    return this.formService.lintFormSchema(input);
  }
}
