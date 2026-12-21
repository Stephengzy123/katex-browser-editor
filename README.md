# KaTeX Editor

A lightweight, offline math editor for writing equations, notes, and worked solutions. Type LaTeX and see the result immediately.

[Open the hosted editor](https://stephengzy123.github.io/katex-browser-editor/).

[Offline download page](https://stephengzy123.github.io/katex-browser-editor/download.html).

## Getting started

On the offline download page, click **Download HTML file**, then open the saved `KaTeX Editor.html` in a modern browser. The standalone file includes all the CSS and JavaScript it needs.

## Features

- Live KaTeX preview
- Equation mode and Text + math mode
- Nested folders and searchable documents with up to 10 tabs open at once
- Notation builders and formatting helpers
- Basic Markdown formatting
- Local PNG/JPEG image insertion with resizing
- Light and dark themes
- PDF and source downloads
- Session import/export, including images and edit history

## Writing math

In **Equation** mode, enter LaTeX directly:

```latex
\sum_{n=1}^{\infty}\frac{1}{n^2}=\frac{\pi^2}{6}
```

In **Text + math** mode, mix ordinary text with inline or display math:

```latex
The resistance is $R=\frac{V^2}{P}$.

$$
R=\frac{52900}{4180}\approx12.6\,\Omega
$$
```

Supported delimiters include `$…$`, `$$…$$`, `\(…\)`, and `\[…\]`.

Use **Insert notation** to build formulas from editable fields. Use **Format** to apply alignment or other layouts to selected source text.

Use **Settings → Document settings** for the active document’s font and full-size math. In Files, right-click a document or folder for a single setting. **View all settings** opens the full form. Duplicating a document or folder starts each copied document with a fresh undo history and a copy timestamp.

## Basic Markdown

Start a line with `-# ` for small text, such as `-# Source: **Question 3**`.

Text + math mode supports:

- `**bold**`
- `*italic*` or `_italic_`
- `~~strikethrough~~`
- `# Heading`
- Bulleted and numbered lists
- Inline code and fenced code blocks

LaTeX inside math delimiters is preserved. Raw HTML, links, and external Markdown images are displayed as literal text.

## Images

Use **Insert image** in Text + math mode, with the cursor outside a formula.

Choose the image width before inserting it, then resize or remove it from the preview. Image-editing controls are hidden while the preview is expanded.

Image limits:

- PNG and JPEG only
- Maximum input size: 10 MB
- Maximum input resolution: 25 megapixels and 16,000 pixels per side
- Images are re-encoded and reduced to at most 2,400 pixels per side
- Maximum stored size: 5 MB per image and 25 MB per tab
- Maximum 32 stored images per tab, including images retained for undo

Images are included in PDFs and session backups. Image markers are omitted from `.tex` downloads.

## Tabs and settings

Use **New tab** to create a document. Click a tab’s pencil icon to rename it.

The tab name is used for source and session downloads and suggested as the PDF filename.

Open the **settings gear** beside New tab to manage:

- Light or dark appearance
- Document font for preview and PDF (Sans serif or the bundled KaTeX serif font)
- Full-size math for the current tab
- Downloads
- Session import/export
- Workspace backups including closed documents
- Features and help

Full-size math defaults to on for new tabs. Each tab remembers its own setting.

## Saving and undo

Documents, images, and edit histories save automatically in the current browser.

Keyboard shortcuts:

| Action | macOS | Windows/Linux |
|---|---|---|
| Undo | Cmd-Z | Ctrl-Z |
| Redo | Cmd-Shift-Z | Ctrl-Shift-Z or Ctrl-Y |

Open **Files** to find saved documents. Existing tabs migrate to the workspace root. Closing a tab keeps the document. Use **…** beside any folder or document to rename it, move it, or change its history setting. Choose **Workspace root** to move it out of a folder. Moving a folder moves its contents. In **All files**, drag a document above or below another document to reorder it, or drop a document or folder onto a folder or **Workspace root**. The open tab order stays independent.

**Recent** shows the most recently opened documents first. Click the star beside a document to add it to **Starred**. Use **… → Move to Trash** to remove a document or folder from the tree. Trash items are permanently removed after 30 days by default. Set a custom number of days or Never in **Files → Defaults**. Cleanup runs when the editor starts and when you open Trash. Existing items get a fresh period on upgrade or workspace import. Restoring a folder brings back its contents. Documents return to their original folder when available, otherwise to the root.

Choose the font for new documents in **Files → Defaults**. Existing documents, copies and imports keep their own fonts.

**Files → Defaults** also controls saved undo history and whether the preview follows source scrolling. Both can be overridden for folders and documents via **…**. Documents inherit the nearest folder setting unless overridden. Turning persistence off removes saved undo history while keeping the current text and in-memory undo. The size indicator estimates the serialized workspace, excluding browser overhead and recovery copies.
There is no application-imposed edit-count cap, but browser storage limits still apply.

Browser storage is not a permanent backup. Clearing browser data, using a different browser profile, or moving the editor may make saved work unavailable. Export JSON backups regularly.

## Downloads and backups

### PDF

Choose **Settings → Download PDF**, then **Download PDF** in the layout window to save an image-based PDF locally. For selectable text, choose **Print → Save as PDF** instead.

The PDF prints the rendered preview, using the current tab’s Full-size math setting. Editor controls are excluded, and the page uses a white background.

### LaTeX source

Choose **Download .tex** to save the typed source with image markers removed.

Markdown remains Markdown in this download. The editor does not convert the document into a complete, compilable LaTeX project.

### Sessions

- **Export session:** backs up the current tab, including its images and undo/redo history.
- **Export workspace:** backs up folders, open and closed documents, and persistent history.
- **Import session:** opens a single-session backup in a new tab when space is available. Importing a workspace or legacy all-tabs backup replaces the workspace after confirmation.

Keep exported JSON files somewhere separate from the browser.

## Privacy

Documents and images are processed locally. The editor does not upload them to a server.

Files you download or share may contain your document text, images, and—when exporting sessions—previous edits.

## Limitations

- KaTeX supports a subset of LaTeX math notation; this is not a full LaTeX compiler.
- Browser printing may paginate differently from direct PDF downloads.
- Very wide equations may be reduced in size to fit the PDF page.
- Saved work is local to the browser and is not automatically synchronized between devices.

## Acknowledgments

Math rendering is powered by [KaTeX](https://katex.org/).

## License

The editor code is licensed under the [MIT License](LICENSE), copyright
2026 Ziyu Gu.

Bundled KaTeX code uses MIT, and the bundled KaTeX fonts use the SIL Open Font
License 1.1. See [third-party notices](THIRD_PARTY_NOTICES.md) for the full license
texts and attributions. The standalone HTML includes these notices as well.

<small>Note: This README was generated by ChatGPT.</small>

## Development

The hosted editor starts at `src/index.html`. Edit the markup there, the app
styles in `src/editor.css`, or the app logic in `src/editor.js`. The bundled
KaTeX assets are in `src/vendor/`.

After editing the source, run `python3 scripts/build-offline.py` to regenerate
`KaTeX Editor.html` for offline downloads. Commit the source and regenerated
file together.

### Asymptote diagrams

Enable **Settings → Render Asymptote diagrams** and use a fenced block in Text + math.

```asy
size(180);
pair A=(0,0), B=(4,0), C=(1,3);
draw(A--B--C--cycle);
dot("$A$",A,SW);
dot("$B$",B,SE);
dot("$C$",C,N);
```

The first diagram downloads about 33 MB of compiler assets from jsDelivr. The browser stores them in IndexedDB separately from document backups. The standalone editor can compile offline once cached in that browser. Clearing site data or switching browsers requires another download. Only the compiler files are requested. Diagram source stays local.

Closed `asy` and `asymptote` blocks render after an 800 ms pause. The editor renders literal math strings in the first argument of `dot` and `label` with KaTeX. Plain strings use native lettering. Complex labels can overlap because Asymptote reserves space for one character. There is no full TeX engine or 3D viewer.

In split view, use the slider or Smaller and Larger buttons below the diagram to change a single numeric `size(200);` or insert one when absent. Edit expressions, multiple directives and two-dimensional sizes directly in source. Each diagram has a 15-second worker timeout. Turn the option off to display the original code.
