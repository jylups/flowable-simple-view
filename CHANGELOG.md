# Changelog

All notable changes to `@jylups/flowable-simple-view` are listed here.

## Unreleased

## 0.1.0 (2026-12-01)

The first release.


- Repository, CI and release workflow.
- `processOutline` and `caseOutline`: a BPMN process or a CMMN case plan as a
  plain-language outline. `layoutFlow`: a small left-to-right layered layout.
  The plain-words helpers `plainName`, `plainCondition`, `personaOf`,
  `screenOf` and `humanize`.
- `renderProcessOutline` and `renderCaseOutline`: the Simple view drawn as
  plain DOM into an element, with `update` and `destroy`, an icon hook, and an
  error box instead of an exception.
- `simple-view.css`: `fsv-` classes and the custom properties `--fsv-surface`,
  `--fsv-surface-ground`, `--fsv-border`, `--fsv-text`,
  `--fsv-text-secondary`, `--fsv-accent` and `--fsv-font-size`; light and dark
  defaults, forced with `data-fsv-theme`.
