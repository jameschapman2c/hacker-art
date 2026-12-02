// Waiting for GitHub to count pushed art commits toward the owner's contributions.
//
// On 2026-12-01 a publish created the art repository and pushed 500, 500 and 254 commits seconds
// apart. GitHub counted the first 1000 and never the last 254 (unchanged after 17 hours), while
// November's 500, 500 and 224 to a repository created two days earlier were all counted within
// 10 minutes. So publish now lets a new repository settle, and pushes the next step only once
// GitHub has counted the previous one.

// Commits GitHub counts for `repo` in a commitContributionsByRepository GraphQL response.
export function repoCount(response, repo) {
  const entries = response.data.user.contributionsCollection.commitContributionsByRepository;
  const entry = entries.find((e) => e.repository.nameWithOwner.toLowerCase() === repo.toLowerCase());
  return entry ? entry.contributions.totalCount : 0;
}

export const COUNT_QUERY = `query($login: String!, $from: DateTime!, $to: DateTime!) { user(login: $login) {
  contributionsCollection(from: $from, to: $to) { commitContributionsByRepository(maxRepositories: 100) {
    repository { nameWithOwner } contributions { totalCount } } } } }`;

// Polls `count()` until it reaches `expected`. Returns the last count; throws (exit 4) when
// `timeoutMs` passes first. `sleep` and `now` are injectable for tests.
export function waitUntilCounted({ count, expected, timeoutMs, intervalMs, sleep, now = Date.now, log = () => {} }) {
  const deadline = now() + timeoutMs;
  for (;;) {
    const counted = count();
    if (counted >= expected) return counted;
    if (now() >= deadline) {
      throw Object.assign(
        new Error(`GitHub has counted ${counted} of ${expected} art commits after ${Math.round(timeoutMs / 60000)} minutes; nothing more pushed. Rerun publish --yes later to continue`),
        { exitCode: 4 },
      );
    }
    log(`waiting   GitHub has counted ${counted} of ${expected} art commits`);
    sleep(intervalMs);
  }
}

// Blocks the process for `ms` milliseconds (publish is synchronous).
export function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}
