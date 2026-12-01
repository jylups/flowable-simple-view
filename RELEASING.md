# Releasing

Versions are published to npm from GitHub releases by
[`publish-simple.yml`](.github/workflows/publish-simple.yml), with npm trusted
publishing (no token in the repository) and a provenance statement.

## A release

1. On a branch: set the version in `package.json` and `package-lock.json`
   (`npm version <version> --no-git-tag-version`) and move the CHANGELOG's
   Unreleased entries under the new version.
2. Merge the pull request once CI passes.
3. Create a GitHub release on `main` with the tag `v<version>` (for example
   `v0.2.0`). The workflow checks that the tag matches the version, runs
   `npm run all` and publishes. A prerelease version such as `0.2.0-next.0`
   goes to the npm dist-tag `next`, so `latest` stays on the last stable one.
4. Check: `npm view @jylups/flowable-simple-view version`.

## The first version, 0.1.0

npm attaches a trusted publisher only to a package that already exists, so
0.1.0 is published by hand once:

1. Release steps 1 and 2 above.
2. On `main`, from a machine logged in to npm as `jylups` (`npm whoami`):

   ```sh
   npm ci
   npm publish --access public
   ```

   `prepublishOnly` runs `npm run all` first.
3. On npmjs.com, in the package's settings, add a trusted publisher: GitHub
   Actions, owner `jylups`, repository `flowable-simple-view`, workflow
   `publish-simple.yml`.
4. Create the GitHub release `v0.1.0`. Its publish run fails at the publish
   step because 0.1.0 is already on npm; that is expected for this version
   only.

From 0.1.1 on, the release workflow publishes.
