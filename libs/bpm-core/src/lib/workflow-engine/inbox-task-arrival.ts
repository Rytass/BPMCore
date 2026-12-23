/**
 * When a transferred task arrived. A transfer replaces the task with a new one,
 * but the inbox counts the wait from when the stage first arrived, so the
 * replacement carries the arrival of the task it came from. Dropping the call
 * of {@link readTransferCarriedArrivals} makes a transfer start the clock anew.
 */
import { In, Repository } from 'typeorm';
import { ActivityLogEntity } from './activity-log.entity';
import { TaskEntity } from './task.entity';
import { ActivityLogEventTypeEnum } from './workflow-engine.enums';

type ArrivalTask = Pick<TaskEntity, 'createdAt' | 'id' | 'slaStartedAt'>;

/** A task's own arrival, without looking at where it came from. */
export function readOwnTaskArrival(task: ArrivalTask): Date {
  return task.slaStartedAt ?? task.createdAt;
}

/**
 * The source task ids behind `taskId`, nearest first. Stops at a task seen
 * before, so a looping trail cannot run for ever.
 */
function readTransferTrail(
  taskId: string,
  sourceByTaskId: ReadonlyMap<string, string>,
): readonly string[] {
  const seen = new Set([taskId]);
  const trail: string[] = [];

  for (
    let next = sourceByTaskId.get(taskId);
    next !== undefined && !seen.has(next);
    next = sourceByTaskId.get(next)
  ) {
    seen.add(next);
    trail.push(next);
  }

  return trail;
}

/**
 * The arrival of each task in `tasks` that a transfer created, by task id; a
 * task not in the answer arrived at {@link readOwnTaskArrival}.
 *
 * The trail is followed until a task that has `slaStartedAt` (a sequential
 * signer's turn started there) or has no source. Where the link or the source
 * task is missing, the last task reached stands.
 *
 * Two queries however long the trails are, and none when no task can have been
 * transferred: a transfer always leaves a step on the delegation chain.
 */
export async function readTransferCarriedArrivals(
  tasks: readonly TaskEntity[],
  activityRepository: Repository<ActivityLogEntity>,
  taskRepository: Repository<TaskEntity>,
): Promise<ReadonlyMap<string, Date>> {
  const transferable = tasks.filter(
    (task): boolean =>
      !task.slaStartedAt && Boolean(task.delegationChain?.length),
  );

  if (!transferable.length) {
    return new Map();
  }

  // By instance, which is indexed; `task_id` is not.
  const activities = await activityRepository.find({
    select: { id: true, payload: true, taskId: true },
    where: {
      eventType: ActivityLogEventTypeEnum.TASK_CREATED,
      instanceId: In([...new Set(transferable.map((task) => task.instanceId))]),
    },
  });
  const sourceByTaskId = new Map(
    activities.flatMap((activity): readonly (readonly [string, string])[] => {
      const source = activity.payload['transferredFromTaskId'];

      return typeof source === 'string' && activity.taskId
        ? [[activity.taskId, source]]
        : [];
    }),
  );
  const trails = transferable.map(
    (task): readonly [TaskEntity, readonly string[]] => [
      task,
      readTransferTrail(task.id, sourceByTaskId),
    ],
  );
  const sourceIds = [...new Set(trails.flatMap(([, trail]) => trail))];

  if (!sourceIds.length) {
    return new Map();
  }

  const sources = await taskRepository.find({
    select: { createdAt: true, id: true, slaStartedAt: true },
    where: { id: In(sourceIds) },
  });
  const sourceById = new Map(sources.map((task) => [task.id, task]));

  return new Map(
    trails.map(([task, trail]): readonly [string, Date] => {
      let origin: ArrivalTask = task;

      for (const sourceId of trail) {
        const source = origin.slaStartedAt
          ? undefined
          : sourceById.get(sourceId);

        if (!source) {
          break;
        }

        origin = source;
      }

      return [task.id, readOwnTaskArrival(origin)];
    }),
  );
}
