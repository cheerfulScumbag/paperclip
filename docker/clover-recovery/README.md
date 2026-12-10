# Clover patch recovery

Recovered from `/home/kenn/Projects/stickemup-autonomous/infrastructure/paperclip` on Clover. Mort has been decommissioned. These files preserve deployment patches, not a complete history of the running image.

Recovery base: upstream-aligned `master`, commit `f95d4415a1a801522004cf0b4fd76f05fb1d1ea0`.

## Applied to source

`routine-parent-lock.patch` applied cleanly, including its native-queue and service regression tests. Read-only parent authorization uses shared task locks; mutation checks keep their update locks.

## Blocked by a source conflict

`legacy-repair-stop.patch` has NOT been applied. Its import and cancellation-check hunks conflict with `server/src/services/agent-execution-stop.ts`. The deployed patch expects an existing `isRefusedAtExecutionStart` check that this upstream revision does not contain. Review the prerequisite behavior and add regression coverage before porting the exception. Do not bypass process-stop evidence merely to make the patch apply.

Both Dockerfiles and both original patches are preserved here unchanged. The Dockerfiles depend on existing local image layers and are historical recovery artifacts, not build recipes for this checkout. Their patch hashes attest the original patch bytes. Do not substitute a rebased patch without updating its hash and verifying the resulting image separately.

## Verification

Run from the repository root:

- `git diff --check`: passed after applying the routine patch.
- `git apply --reverse --check docker/clover-recovery/routine-parent-lock.patch`: passed, confirming the routine patch is present.
- `git apply --check docker/clover-recovery/legacy-repair-stop.patch`: failed with a source conflict; no partial source application.
- `corepack pnpm verify`: exited 2 because the recovery Dockerfile is unclassified and requires broader CI coverage. No Vitest tests ran. This fresh checkout has no installed dependencies.

The routine regression tests still require a dependency install and isolated PostgreSQL verification. The previous deployment's test results do not establish compatibility with this newer upstream base. No push, merge to master, build, migration, inference or deployment was performed.
