# Contributing to FukuFlow

Thank you for helping improve FukuFlow.

## Report an issue or suggest an improvement

Open an [issue](https://github.com/gArtur/FukuFlow/issues) and include the version, operating system, installation method, and relevant steps or screenshots. Use fictional portfolio data or enable Privacy mode before sharing financial screenshots.

## Submit a pull request

1. Fork the repository and create a branch from `main`.
2. Follow the [development guide](docs/development.md) to run FukuFlow locally.
3. Keep the change focused, add relevant tests for changed behavior, and run the checks below.
4. Open a pull request with a short summary, test results, and screenshots for UI changes.

```bash
npm run lint
npm run format:check
npm run typecheck
npm test
npm run test:server
npm run test:e2e
```

Contributions to FukuFlow are distributed under the project's [MIT License](LICENSE).
