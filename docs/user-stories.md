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


### US-004: Create a GitHub page for the project
As a developer
I want to create a GitHub page for the project
So that I can share the project with others and have a public repository for contributions.
With gitHub action generate release packages for Windows, Mac, and Linux and publish them to the GitHub page, so that users can easily download and try the app without needing to build it from source.
Offer dowloadable packages for users who want to try the app without building from source: windows, Mac and linux
**Acceptance Criteria**
- GitHub repository created with appropriate README and documentation
- GitHub Pages site set up with project information and download links
- Release packages available for Windows, Mac, and Linux
- CI workflow includes steps to build and publish release packages


### US-005: Implement NEW file and tabs
As a user
I want to create new files and have multiple tabs open.
Tabs should show the filename and an asterisk if there are unsaved changes. I should be able to switch between tabs, close them, and see a warning if I try to close a tab with unsaved changes.
When placing the mouse over the tab, a tooltip should show the full file path. The tab bar should be scrollable if there are more tabs than can fit in the window.
**Acceptance Criteria**
- Can create new files in the editor
- Multiple tabs can be opened simultaneously
- Tabs display filename and unsaved changes indicator
- Can switch between tabs and close them
- Warning appears when closing a tab with unsaved changes
- Tooltip shows full file path on hover
- Tab bar is scrollable when there are many tabs
- Pass all unit, integration, and E2E tests for tab management and file operations.
- Do not stop until all tests are passing.


### US-005: Implement File menu
As a user
I want to have a File menu with options for New, Open, Save, Save As, and Recent Files. The Recent Files submenu should show a list of recently opened files for quick access.
**Acceptance Criteria**
- File menu is implemented with New, Open, Save, Save As, and Recent Files options
- Recent Files submenu displays a list of recently opened files
- File menu options work correctly and trigger the appropriate actions
- Pass all unit, integration, and E2E tests for file menu functionality and recent files management.
- Do not stop until all tests are passing.

### US-006: Implement settings menu
As a user
I want to have a Settings menu where I can configure preferences like theme (light/dark),font size, and auto-save interval. Changes in settings should be saved and persist across app restarts. The settings menu should be organized into sections (e.g., Appearance, Editor, Auto-save). Add a themes menu with at least two themes: light and dark. The theme should apply to the entire app, including the editor and UI components. The settings menu should also include a preview section where I can see how the selected theme will look before applying it. Also add a section to setup up URL and key for any future AI features, even if they are not implemented yet.
**Acceptance Criteria**
- Settings menu is implemented with organized sections
- Theme selection applies to the entire app and has a preview option
- Font size can be adjusted and persists across restarts
- Auto-save interval can be configured and persists across restarts
- AI configuration section is present for future use
- Pass all unit, integration, and E2E tests for settings management and persistence.
- Do not stop until all tests are passing.

### US-007: Implement Auto-save
As a user
I want the app to automatically save my work at regular intervals, so that I don’t lose changes if I forget to save or if the app crashes. I should be able to configure the auto-save interval in the settings, and there should be an indicator showing when the last auto-save occurred.
**Acceptance Criteria**
- Auto-save functionality is implemented and saves changes at regular intervals
- Auto-save interval can be configured in settings
- Indicator shows when the last auto-save occurred
- Pass all unit, integration, and E2E tests for auto-save functionality and settings management

### US-008: Implement Edit menu option Find and Replace
As a user
Add Edit menu option for: copy, cut, paste, find and replace. The find and replace feature should support basic search functionality, including case sensitivity and whole word matching. I should be able to replace individual occurrences or all occurrences at once. The find and replace interface should be intuitive and easy to use, with clear options for search and replace actions.
**Acceptance Criteria**
- Find and replace functionality is implemented in the editor
- Supports case sensitivity and whole word matching
- Can replace individual occurrences or all occurrences at once
- User interface for find and replace is intuitive and easy to use
- Pass all unit, integration, and E2E tests for find and replace functionality in the editor.
- Do not stop until all tests are passing.

### US-009: Implement View menu option
As a user
Add a View menu with options to toggle the visibility of the sidebar and status bar. The sidebar should show the file explorer and the status bar should display information like word count and current line/column. It should offer toggle for number of lines.

**Acceptance Criteria**
- View menu is implemented with options to toggle sidebar and status bar visibility
- Sidebar displays file explorer when visible
- Status bar shows word count and current line/column when visible
- Option to toggle line numbers in the editor
- Pass all unit, integration, and E2E tests for view menu functionality and UI component visibility management.
- Do not stop until all tests are passing.

### US-010: Implement AI Tooling sidebar
As a user
Add a sidebar for AI tools that can be used to enhance the writing experience. This sidebar should be on the right with a toggle button on the far right  and on the view menu. All options on the view menu should have a checkmark when active.
The AI tooling sidebr should have these buttons on top: "Grammar check", "Show dont Tell", "Character development", "Conflict development", "Engagement". Each tool should send a query to the AI API with the current document content and display the results in the same sidebar. The sidebar should be collapsible to maximize editing space when needed. The AI tools should provide actionable feedback that can be easily applied to the document.
Do not go too deep into the implementation of the AI tools themselves, just make sure the sidebar is set up and can send queries to a mock API endpoint, and display results in a user-friendly way. The actual AI functionality can be implemented in future user stories.

**Acceptance Criteria**
- AI Tooling sidebar is implemented and can be toggled from the view menu
- Sidebar contains buttons for Grammar Check, Show Don't Tell, Character Development, Conflict Development, and
Engagement
- Each tool sends a query to the AI API with the current document content and displays results in
the sidebar
- Sidebar is collapsible to maximize editing space
- AI tools provide actionable feedback that can be easily applied to the document
- Pass all unit, integration, and E2E tests for AI tooling sidebar functionality and API
integration.
- Do not stop until all tests are passing.

### US-011 Improve AI Tooling sidebar with
As a user
I want the following buttons on the AI tooling sidebar:
1. Story: stakes, tension, purpose, progression
2. Character: desire, conflict, change, emotion
3. Immersion:  show vs tell, sensory detail, dramatization
4. Dialogue: voice, subtext, conflict
5. Pacing: rhythm, hooks, momentum
6. Style: clarity, concision, voice, readability
7. Grammar: polish, consistency, correctness
The actual AI functionality can be implemented in future user stories.
Acceptance Criteria
- AI Tooling sidebar is updated with new buttons for Story, Character, Immersion, Dialogue, Pacing, Style, and Grammar
- Each button sends a query to the AI API with the current document content and displays results in the sidebar
- Sidebar remains collapsible to maximize editing space
- AI tools continue to provide actionable feedback that can be easily applied to the document
- Pass all unit, integration, and E2E tests for updated AI tooling sidebar functionality and API integration.
- Do not stop until all tests are passing.

### US-012: Add Open Folder option to File menu
As a user
I want to be able to open an entire folder from the File menu, so that I can easily access and edit multiple files within that folder. When I open a folder, the sidebar should display the folder structure, allowing me to navigate between files and subfolders. I should be able to open files from the sidebar and have them open in new tabs in the editor. The app should remember the last opened folder and automatically load it on startup for quick access to my work. Also change the emojis for files and folders in the sidebar to icons as we already have in other parts of the app. Also, I would like to be able to open the app indicating a specific file or folder from the command line, so that I can quickly jump into editing without having to navigate through the UI.
**Acceptance Criteria**
- Open Folder option is added to the File menu
- Sidebar displays folder structure when a folder is opened
- Can navigate between files and subfolders in the sidebar
- Files opened from the sidebar open in new tabs in the editor
- Files and dirs can be renamed
- Files and dirs can be deleted
- Files and dirs can be moved
- App remembers the last opened folder and loads it on startup
- Can open the app with a specific file or folder from the command line
- Pass all unit, integration, and E2E tests for folder opening, sidebar navigation,
and command line file/folder opening functionality.
- Do not stop until all tests are passing.

### US-013: Add files with prompts for AI tools.
The APP should contain some preloaded files with prompts for the AI tools, so that users can quickly get started and see how the AI features work. These files should be accessible from the File menu under a new submenu called "AI Prompts".
The files will be: AGENT_EDITOR.md, STORY.md, CHARACTER.md, IMMERSION.md, DIALOGUE.md, PACING.md, STYLE.md, GRAMMAR.md. Each file will contain specific prompts related to its topic that users can use to test the AI tools and see how they can enhance their writing. The files should be read-only to prevent accidental modifications, but users should be able to copy content from them to use in their own documents.
Get these files from the current docs/flaire directory.
We should store these files in a specific general config folder that is not meant to be edited by users, and make sure they are included in the app package when building for distribution.
**Acceptance Criteria**
- Preloaded AI prompt files are added to the app package in a config folder
- AI Prompts submenu is added to the File menu
- Each prompt file is accessible from the AI Prompts submenu
- Prompt files are read-only but allow content to be copied
- Pass all unit, integration, and E2E tests for AI prompt file accessibility and read
-only functionality.
- Do not stop until all tests are passing.

### US-014: Default theme

The app should start with a light theme using the following properties on the editor
"editor.fontFamily": "'Libre Baskerville','EB Garamond', serif", fontSize: 24, with Ivory background and darkgrey font color.
This default theme should be easily toggled with dark style, and options on view menu should include font settings and background color.
Changes should be persistent.
Also, include a directory where we can define themes for the editor.

### US-015: Line numbers toggle and page layout
As a user
I want to show or hide line numbers (hidden by default), and to write on a "page": the editor takes 70% of the width by default, centered, on a slightly darker background, so that I see a page on my screen. The page width can be changed.
**Acceptance Criteria**
- Line numbers are hidden by default and can be toggled from the View menu and Settings
- The editor is shown as a centered page, 70% of the editor area wide by default, on a slightly darker background
- The head (top edge) of the page is visible; the page has no visible end, it runs on down past the bottom of the view
- Page width can be changed from the View menu (50%–Full Width) and Settings
- Changes persist across restarts
- Pass all unit, integration, and E2E tests.

### US-016: Book project
As a User, I want to create a project for a book where I get a folder and a layout of the book elements including these folders: Chapters with chapter001.md, chapter002.md,... Characters: character01.md, character02.md, Plot: main.md, subplot01.md,.. Locations: location01.md,ARCHIVE.Create those sample files but let the user rename them.

### US-017: Public site
We create a home page with a single page where we show a screenshot, title description and a summary of features, along with clear download button on top navbar and on the center of the page. We need also to create build tasks for windows, macos and linux inside github, that will be run after merge. Those artifacts should be included or linked in that home page.

### US-018: syntax/grammar correction
We should apply a basic syntax/grammar correction using some npm library that we can apply here. Problems should be highlighted (toggle option on view), and mechanism to whitelist words that will be saved as part of project or in general.

### US-019 apply AI revision on content
When we open a chapter or any file, we should be able to click on AI analisis tools. These tools should use the connection to the configured AI api and ask for review on that matter. So, we need to support different AI tools detected by the API url: opencode, openrouter, claude, openai, etc. For each of the flaire skills, it should add the context of docs/flaire.
The feedback should be asked to be formatted so the editor can show issues with a underline and a feedback bubble on the AI tools bar.

### US-020 Add grammarly account/integration
The editor should have inside settings and option to configure grammarly on the editor so we can apply it while editing. Grammarly, once configured should be toggled, and problems should be highlighted on a right sidebar.

### US-021 Integrated GIT
Every project integrates GIT support that will save and commit everything with date and hour commit mesage everytime the editor closes or clicks on save button, or renames, updates, deletes a file. Use isomorphic-git or any similar tiny library. There should be a Changes sidebar that opens on the left with the history of changes and when you click on them you can see the changes on files and differences.
For deleted files there should be a recover file option. Same for deleted contents.

### US-022 Full screen mode
Add a full screen mode that gets all screen, just the editor screen so the user just sees the page and the background. Use ESC to escape.


### US-023 Try online
Add the editor available to use online, withouth saving pages, so people can try features before downloading it. The demo editor should have some chapters, characters, plots, scenarios and archive files.

### US-224 Productivity tools
Add a pomodoro timer on the tools menu. Default to 25, but make it changeable. Also, when you open the editor, show a page with growinf trees depending on editor usage (tree) and added lines (tree branches). Also numeric stats and graps below. Trees shouls simulate simple cute pine trees as in trees productivity app.

### US-025 i18n for editor and website
We should also apply grammar checks in all the languages that the library supports, and editor UI should have i18n in those languages.

### US-026 UI improvements
We shoould have a dialog for UI settings, where we set page color, bg color, font size, font family (including system fonts if possible).
Also we should add basic font changes on the menu bar (can be toggled), to set header (3 sizes), italic, bold, . Add tool menu to show advanced format, all of them must be markdown based. We do not show the source, just how it looks. Option in tools to toggle to source.

### US-027 Project explorar
The project explorar should show a tree with the dirs and files inside (chapters, characters, etc). Also The editor needs to add some .flaire hidden dir inside project dirs or something so the editor can recognize that its a flaire project. Also, if the user selects a folder to open, it should open a dialog and offer to convert to a flaire project, adding directories and letting the user to move files inside those dirs. Add small icons to represent chapters, characters, plots instead of just dir icon. Also, the editor should treat equally files with txt and md, markdown on .txt file should be visualized as markdown on the editor.

### US-028 Themes
Inside view, offer a themes options that offers several themes. Use well-known themes present in code editors, and show them with a small preview. Add a feature in the website explaining themes.

### US-029 Export
Inside file menu offer export that opens a dialog. This should offer several options to export to. First, the list of chapters that you can select/unselect then the format: pdf, html, mobi, epub, doc. Do not implement untill you check the size this formats would require.

### US-030 Tasks. Mini Trello
Inside tools we add a button that opens a mini trello for the project where user can set columns, by default will be Todo, Doing, Done,
with cute rounded cards where each card has title, description and checkboxlist. Task cards have the same size and text collapses ifi its too big. Colors can be customized with the themes. Trello exists if a project exists.

### US-031 Support for Basque
We need to add support for basque language on the UI, on the web and specially for grammar correction. If the grammar correction is not available with the current library, then suggest alternatives.

### US-032 Background noises
A new tool for background noise generation. Autogenerate synthetic sounds like brown, white, etc, special frequency sounds. Also add sounds from open api or generate sample sounds as in noises.online, ambient sounds that you can combine.

### US-033 Explorer functions
The explorar file operations should work. You should be able to add dirs, rename them, remove them (with confirmation), same with files. You should be able to add, rename, move, delete them.