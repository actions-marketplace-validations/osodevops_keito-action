# Contributing

## Local Setup

```bash
npm install
npm test
npm run typecheck
npm run build
```

## Release Build

The action runs from `dist/index.js`, so source changes must be bundled before a
release.

```bash
npm run build
git diff -- dist/index.js
```

## Design Notes

- Keep the action dependency-light.
- Preserve compatibility with the Keito CLI v2 API contract.
- Add tests for every new event parser or billing heuristic.
- Do not log API keys, GitHub tokens, or full request headers.
- Do not add `.github/workflows/*` to this repository. GitHub Marketplace
  action repositories must not contain workflow files.
- Keep release readiness docs current if GitHub Marketplace requirements change.
