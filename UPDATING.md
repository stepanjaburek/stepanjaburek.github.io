# Updating this website

All edits push to `main` and auto-deploy via GitHub Actions in ~2 minutes.

## Add a paper
Edit `data/papers.yaml` and add an entry:
```yaml
- id: "short-slug"           # URL-safe slug for visualization links and #item-<id> anchors (optional; defaults to slugified title)
  title: "Paper Title"
  short_title: "Short Label" # 2–4 word hover label on the research map (optional)
  authors: ["Štěpán Jabůrek", "Coauthor Name"]
  year: 2026
  field: "Comparative Politics & IR" # Comparative Politics & IR | Political Ideology | Methods & Data | Science of Science
  status: "WP"               # published | accepted | minor revisions | R&R | WP | preprint
  venue: ""                  # journal or preprint repository name (optional)
  link: ""                   # DOI or external URL (optional)
  pdf: "files/your-paper.pdf"  # if you upload the PDF below (optional)
  code: ""                   # replication code URL (optional)
  abstract: ""               # expandable abstract text in the table drawer (optional)
  summary: ""                # concise 1-sentence summary shown in the research map popover (optional)
  tags: ["IR", "NLP"]        # topic/method tags shown as popover chips (fallback for edges only if `related:` is omitted) (optional)
  related: ["other-item-id"] # explicit IDs of linked papers/datasets; controls the edges drawn on the research map (optional)
  # lead: false              # optional override: by default, if authors[0] is a co-author, they are labeled "(lead)"; set false for alphabetical order or pass a name / list of names
```
If you have a PDF, drop it into `static/files/` (e.g. `static/files/io-scapegoating-2026.pdf`) and reference it via `pdf: "files/io-scapegoating-2026.pdf"`.

### Contribution fields (`field:`)
- `"Comparative Politics & IR"` (legacy aliases `"IR"`, `"Comparative Politics"`, `"International Relations/IPE"`, `"IR/IPE"`, `"IPE"`, `"EU/IR"` also map here) — `01 · Comparative Politics & IR` (`#field-comparative-politics-ir`)
- `"Political Ideology"` — `02 · Political Ideology` (`#field-political-ideology`)
- `"Methods & Data"` (legacy aliases `"Methods"`, `"Data"` also map here) — `03 · Methods & Data` (`#field-methods-data`)
- `"Science of Science"` — `04 · Science of Science` (`#field-science-of-science`)

### Optional research map keys
Both `data/papers.yaml` and `data/datasets.yaml` support these optional fields used by the interactive research visualization:
- `id`: short URL-safe slug (e.g. `discipline-of-office`); used for cross-references in `related` and row anchors (`#item-<id>`).
- `short_title`: concise 2–4 word label shown on hover in the visualization.
- `summary`: 1-sentence plain-text overview displayed in the map popover (kept separate from the longer `abstract` / `description` drawer).
- `tags`: list of topic/method tags (e.g. `["IR", "parliamentary-text", "NLP"]`) displayed as popover chips (and used as an automatic edge fallback only if `related` is omitted).
- `related`: list of related item `id`s that explicitly controls the connection edges drawn on the research map.

### Status values (`status:`)
- `"published"` (or `"published in journal"`) — shows `Venue, Year` in bold italics (or `Published, Year`)
- `"accepted"` — shows `Accepted, Venue` (or `Accepted, Year`)
- `"minor revisions"` — shows `Minor Revisions at Venue` (or `Minor Revisions, Year`)
- `"R&R"` (or `"revise and resubmit"`) — shows `R&R at Venue` (or `R&R, Year`)
- `"WP"` (or `"working paper"`) — shows `Working Paper, Year`
- `"preprint"` — shows `Preprint, Venue, Year` (or `Preprint, Year`)

## Add a co-author website link
Edit `data/coauthors.yaml` and map the co-author's name (matching `data/papers.yaml` / `data/datasets.yaml`) to their URL:
```yaml
"Coauthor Name": "https://example.com/"
```

## Add a dataset
Edit `data/datasets.yaml` (automatically included in `03 · Methods & Data` with a `Dataset` badge):
```yaml
- id: "dataset-slug"
  title: "Dataset name"
  short_title: "Short Label"
  authors: ["Štěpán Jabůrek"]
  year: 2026
  field: "Methods & Data"
  type: "dataset"
  status: "published"
  venue: "Harvard Dataverse"
  link: "https://doi.org/..."
  description: "Full description for the table drawer."
  summary: "One-sentence summary for the research map popover."
  tags: ["open-data", "parliamentary-text"]
  related: ["related-paper-id"]
```

## Add an "Other stuff" entry (R Packages or Web Apps)
Edit `data/other.yaml`:
```yaml
# Under r_packages to add an R Package:
r_packages:
  - name: "packageName"
    description: "Brief description of the R package."
    link: "https://github.com/..."

# Under web_apps to add a Web Application:
web_apps:
  - name: "App Name"
    description: "Brief description of the dashboard."
    link: "https://..."
    image: "images/app.png" # Optional: screenshot under static/images/
```

## Update bio / homepage prose
Edit `content/_index.md` (the body below the front matter).

## Update CV
Replace `static/files/cv.pdf` with the new PDF (same filename).

## Change photo
Replace `static/images/photo.jpg` with a new square image (~400×400).

## Add a project
Edit `data/projects.yaml`.

## Local preview
```
hugo server
```
Open http://localhost:1313.

## Build locally
```
hugo --gc --minify
```
Output goes to `public/`.
