## Flaire AI powered book editor - User Stories


### US-000: Initial setup

As a developer
I want to set up the project structure and minimal dependencies to have a working Tauri app with CodeMirror.
Add the gitignore file to exclude node_modules, dist, and other build artifacts.
Add the minimum testing dependencies and testing setup.
Add GitHub Actions workflow for CI, to pass the tests on every push and pull request.
Add a README.md with basic project information and setup instructions.

**Acceptance Criteria**
- Tauri app initializes successfully
- CodeMirror editor is integrated and functional
- Testing framework is set up and can run basic tests
- GitHub Actions workflow is configured and runs tests on push/PR

### US-001: Open file
As a user
I want to open a file
So that I can edit it

**Acceptance Criteria**
- Can select a file from disk
- File content loads into editor
- Errors are handled
- Supported file types: .txt, .md
- Pass all unit, integration, and E2E tests for file opening.


### US-002: Save file
As a user
I want to save my work
So that I don’t lose changes

**Acceptance Criteria**
- Save overwrites existing file
- "Save As" creates new file
- Supported file types: .txt, .md
- Pass all unit, integration, and E2E tests for file opening.
- Do not stop until all tests are passing.


### US-003: Show current directory content.
As a user
Add a sidebar that shows the content of the current directory, allowing me to quickly open other files without leaving the app. The sidebar must be collapsible to maximize editing space when needed. For files and directories add specific icons to easily distinguish them. The sidebar should also support basic file operations like creating new files/directories, renaming, and deleting.

**Acceptance Criteria**
- Sidebar displays current directory content
- Collapsible sidebar functionality
- Icons for files and directories
- Basic file operations (create, rename, delete) work correctly
- Supported icon file types: .txt, .md, and directories.
- Pass all unit, integration, and E2E tests for file opening.
- Do not stop until all tests are passing.