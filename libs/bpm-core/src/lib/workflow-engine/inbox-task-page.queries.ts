import { Args, Int, Query, Resolver } from '@nestjs/graphql';
import {
  BPMAuthContext,
  BPMAuthenticated,
  BPMCurrentAuthContext,
} from '../bpm-auth';
import {
  InboxTaskFilterInput,
  InboxTaskSortInput,
} from './dto/inbox-task-page.input';
import { InboxTaskPageObject } from './inbox-task-page.object';
import { InboxTaskPageService } from './inbox-task-page.service';

@Resolver()
@BPMAuthenticated()
export class InboxTaskPageQueries {
  constructor(private readonly inboxTaskPageService: InboxTaskPageService) {}

  @Query(() => InboxTaskPageObject, {
    description:
      "The signed-in member's open tasks, searched, sorted and paged over all of them.",
  })
  async inboxTaskPage(
    @BPMCurrentAuthContext() viewer: BPMAuthContext,
    @Args('page', { nullable: true, type: () => Int })
    page: number | null,
    @Args('pageSize', { nullable: true, type: () => Int })
    pageSize: number | null,
    @Args('sort', { nullable: true, type: () => InboxTaskSortInput })
    sort: InboxTaskSortInput | null,
    @Args('filters', { nullable: true, type: () => [InboxTaskFilterInput] })
    filters: readonly InboxTaskFilterInput[] | null,
  ): Promise<InboxTaskPageObject> {
    return this.inboxTaskPageService.readPage(viewer, {
      filters,
      page,
      pageSize,
      sort,
    });
  }
}
