# CV3 Organization Chart

A browser-only DHL CVG workforce dashboard built with HTML, CSS and vanilla JavaScript. No server, sign-in, install, package manager or external library is used. Employee details are processed locally in the browser and are not uploaded.

The dashboard uses DHL’s installed Delivery typeface when available, with system font fallbacks. Main navigation sits on a DHL-yellow header; global filters, CSV actions and load time stay visible in the left panel. The page shell is fixed in the viewport while long tables scroll independently. Chart series use DHL yellow, black and neutral grays. Directory and supervisor tables use a compact, spreadsheet-like grid.

## Open in Microsoft Edge

1. Keep `index.html`, `style.css`, `data.js`, `dashboard.js`, `directory.js`, `orgchart.js` and `app.js` in this folder.
2. Keep the existing source roster as `data.csv` in this folder.
3. Keep the existing `logos` folder beside `index.html`; it contains both `dhl_logo.png` and `CVG IE Logo.png` used by the header.
4. Open `index.html` in Microsoft Edge, or double-click `open_website.bat`.
5. The page automatically loads `data.csv` beside `index.html` when it opens, so users do not need to choose the roster on each visit. Keep the OneDrive-synchronized CSV in this same project folder. The **Load / Update CSV** button remains available when a replacement file is needed. If a browser blocks local-file fetching, serve/open the project from an approved location where the adjacent CSV is accessible; the file picker is a fallback and browser permission rules still apply.

No browser security settings need to be disabled. **Refresh** reloads the default adjacent `data.csv`. If an alternate CSV was selected, refresh uses its saved browser file handle when permission allows. The browser-provided source modification time is shown when available; timestamps are not invented.

## Views and interactions

- **Dashboard:** roster-derived KPI cards and clickable native SVG charts for supervisor, cost center, shift, job title and organizational level.
- **Organization Chart:** SVG hierarchy, expand/collapse, zoom, drag-to-pan, fit/reset, detail panel, reporting-group filtering, search highlighting, fullscreen, SVG export and an easy-view standalone HTML download. The easy-view report lists all currently filtered agents vertically under their supervisors, avoiding the wide-chart panning problem. The level groups come from `Level 4` through `Level 1`; direct-report groupings use `SupervisorFusionId`. Supervisor records not included in the CSV appear as roster hierarchy groups rather than fabricated employees.
- **Employee Directory:** directory search, sorting, all matching roster rows in one vertically scrollable table, detail popup, chart location and CSV export.
- **Supervisor View:** roster-derived supervisor cards and team drill-down.
- **Shift Analysis:** shift totals, role mix and clickable supervisor-by-shift matrix.

Cost-center analysis and the data-quality view are intentionally not included. Cost-center details remain available in the global filter, dashboard chart, directory, and supervisor team summaries.

Filters can be combined from the left-side filter panel; choose **Apply filters** to apply the selected values, or **Clear** to reset them. Directory and organization-chart searches are available within their respective views. Clicking a dashboard chart category applies the corresponding filter.

## CSV behavior

The native parser handles quoted values, embedded commas, escaped quotes, CRLF/LF records, empty cells and multiline quoted values. Employee identifiers remain strings. Missing expected columns are retained as empty values; duplicate records are preserved rather than discarded. A malformed or unrelated CSV does not replace the last valid roster.

The current source file is expected to contain fields such as `FusionId`, `EmployeeName`, `SupervisorFusionId`, `SupervisorName`, `CostCenter`, `CostCenterName`, `CV3 Shifts`, `JobTitle`, `CV3 Employment Status`, `CV3 Employment Type` and the four `Level` fields. CV3-specific shift and employment columns take precedence over their legacy columns. Supervisor names like `Christina Wilson (14056757)` are displayed as `Christina Wilson`; source values and IDs remain intact.

## Data privacy and limitations

There is no authentication or authorization. Anyone with access to the page and the CSV can use the dashboard. The roster is held in browser memory and is not transmitted to a server. Selecting a file grants only the browser permissions it explicitly supports; this app cannot bypass OneDrive or browser permissions, access cloud APIs, or automatically monitor an arbitrary local file. For `file://` launches, CSV fetching and persistent file handles depend on Edge’s current local-file security behavior; the file picker is the supported fallback.
