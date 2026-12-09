# Contributing to Firestore Rules CLI

First off, thank you for considering contributing to `frcli`! We welcome bug reports, feature requests, and pull requests.

## Development Setup

To work on the CLI locally, you need Node.js 20+ installed.

1. **Fork and clone the repository:**

   ```bash
   git clone https://github.com/John-CFO/firestore-rules-generator-cli.git
   cd firestore-rules-generator-cli
   ```

2. **Install dependencies:**

   ```bash
   npm install
   ```

3. **Build the project:**

   ```bash
   npm run build
   ```

4. **Link the CLI globally (optional but recommended for testing):**
   ```bash
   npm link
   ```
   You can now run `frcli` from anywhere on your machine. To test changes, just run `npm run build` again.

## Running Tests

We use Vitest for our test suite. Any PR must keep the tests green.

```bash
npm test
```

### Reference Project Compatibility Testing

We have a manual testing workflow to ensure the CLI handles real-world codebases correctly. If you are making changes to the core discovery logic (`src/core/structureDiscovery.ts`), please test your changes against the reference projects documented in **Section 13 of the README**.

## Pull Request Process

1. Create a new branch for your changes:
   - `feat/your-feature-name` for new features
   - `fix/your-bug-fix` for bug fixes
   - `docs/your-doc-change` for documentation updates
2. Make your changes and commit them using descriptive messages.
3. Fill out the Pull Request template completely.
4. A GitHub Action will automatically run the test suite. Your PR cannot be merged until these checks are green.
5. Ensure all automated tests pass.
