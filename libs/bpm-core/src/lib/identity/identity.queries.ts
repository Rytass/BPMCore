import { BadRequestException, Inject, Optional } from '@nestjs/common';
import { Args, Int, Query, Resolver } from '@nestjs/graphql';
import {
  MemberSelectableSourceType,
  readMemberSelectableSourceTypes,
} from '@rytass/bpm-core-shared/form';
import { DataSource } from 'typeorm';
import { BPMAuthenticated, BPMCurrentMemberId } from '../bpm-auth';
import {
  BPM_ROOT_OPTIONS,
  BPMRootRuntimeOptions,
} from '../bpm/bpm-root-options';
import { readMemberSelectableScopeMemberIds } from '../organization/member-selectable-scope';
import {
  formatDateOnlyInTimeZone,
  resolveBPMOrganizationTimeZone,
} from '../organization/organization-time-zone';
import { IdentityService } from './identity.service';
import {
  MemberProfileObject,
  toMemberProfileObject,
} from './member-profile.object';

const SELECTABLE_MEMBERS_JSON_DESCRIPTION =
  'A member field\'s `selectableMembers` as JSON (`{"sources":[{"type":"SELF"}]}`). ' +
  'When given, only the people it allows the signed-in member are searched ' +
  '(paged inside them, matched on name, email and member id); a source of an ' +
  'unknown type adds nobody. Omit or pass null for the whole directory.';

/**
 * The source types of a `selectableMembersJson` argument; `null` when it sets
 * no restriction. Text that is not JSON is refused rather than read as "no
 * restriction".
 */
function readSelectableSourceTypesArgument(
  selectableMembersJson: string | null | undefined,
): readonly MemberSelectableSourceType[] | null {
  if (selectableMembersJson === null || selectableMembersJson === undefined) {
    return null;
  }

  try {
    return (
      readMemberSelectableSourceTypes(JSON.parse(selectableMembersJson)) ?? []
    );
  } catch {
    throw new BadRequestException('selectableMembersJson must be valid JSON');
  }
}

@Resolver()
@BPMAuthenticated()
export class IdentityQueries {
  private readonly organizationTimeZone: string;

  constructor(
    private readonly identityService: IdentityService,
    @Optional()
    private readonly dataSource?: DataSource,
    @Optional()
    @Inject(BPM_ROOT_OPTIONS)
    rootOptions?: BPMRootRuntimeOptions,
  ) {
    this.organizationTimeZone = resolveBPMOrganizationTimeZone(
      rootOptions?.organizationTimeZone,
    );
  }

  @Query(() => MemberProfileObject)
  async member(
    @Args('memberId', { type: () => String }) memberId: string,
  ): Promise<MemberProfileObject> {
    const metadata = await this.identityService.resolveMember(memberId);

    return toMemberProfileObject(metadata);
  }

  @Query(() => [MemberProfileObject])
  async members(
    @Args('memberIds', { type: () => [String] }) memberIds: readonly string[],
  ): Promise<readonly MemberProfileObject[]> {
    const metadataList = await this.identityService.resolveMembers(memberIds);

    return metadataList.map(toMemberProfileObject);
  }

  @Query(() => [MemberProfileObject])
  async searchMembers(
    @Args('searchText', { type: () => String }) searchText: string,
    @Args('page', { nullable: true, type: () => Int }) page?: number | null,
    @Args('pageSize', { nullable: true, type: () => Int })
    pageSize?: number | null,
    @Args('selectableMembersJson', {
      description: SELECTABLE_MEMBERS_JSON_DESCRIPTION,
      nullable: true,
      type: () => String,
    })
    selectableMembersJson?: string | null,
    @BPMCurrentMemberId() currentMemberId?: string | null,
  ): Promise<readonly MemberProfileObject[]> {
    const options = {
      page: page ?? undefined,
      pageSize: pageSize ?? undefined,
    };
    const allowedMemberIds = await this.readAllowedMemberIds(
      selectableMembersJson,
      currentMemberId,
    );
    const metadataList =
      allowedMemberIds === null
        ? await this.identityService.searchMembers(searchText, options)
        : await this.identityService.searchMembersWithin(
            allowedMemberIds,
            searchText,
            options,
          );

    return metadataList.map(toMemberProfileObject);
  }

  @Query(() => Int)
  async memberCount(
    @Args('searchText', { nullable: true, type: () => String })
    searchText?: string | null,
    @Args('selectableMembersJson', {
      description: SELECTABLE_MEMBERS_JSON_DESCRIPTION,
      nullable: true,
      type: () => String,
    })
    selectableMembersJson?: string | null,
    @BPMCurrentMemberId() currentMemberId?: string | null,
  ): Promise<number> {
    const allowedMemberIds = await this.readAllowedMemberIds(
      selectableMembersJson,
      currentMemberId,
    );

    return allowedMemberIds === null
      ? this.identityService.countMembers(searchText ?? '')
      : this.identityService.countMembersWithin(
          allowedMemberIds,
          searchText ?? '',
        );
  }

  /**
   * The people a `selectableMembersJson` allows the signed-in member, read on
   * the organization's today; `null` when it sets no restriction. Without a
   * signed-in member or without a database the allowed people are nobody, so
   * a restricted search never widens to the whole directory.
   */
  private async readAllowedMemberIds(
    selectableMembersJson: string | null | undefined,
    currentMemberId: string | null | undefined,
  ): Promise<readonly string[] | null> {
    const sourceTypes = readSelectableSourceTypesArgument(
      selectableMembersJson,
    );

    if (sourceTypes === null) {
      return null;
    }

    if (!currentMemberId || !this.dataSource) {
      return [];
    }

    return [
      ...(await readMemberSelectableScopeMemberIds(this.dataSource.manager, {
        fillerMemberId: currentMemberId,
        sourceTypes,
        today: formatDateOnlyInTimeZone(new Date(), this.organizationTimeZone),
      })),
    ];
  }
}
