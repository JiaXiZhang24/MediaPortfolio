# Photography layout editor

Start the editor from this folder:

```sh
python3 photography-editor-server.py
```

Open http://127.0.0.1:4174/alt/photography-editor.html.

- Choose a project, then click the background thumbnail to choose its background photograph. The crop sliders adjust the background's focal point.
- In aligned galleries, drag photos to reorder them. Select a photo and change **Photographs in this row** to make its row larger or smaller. Original photo proportions and aligned row edges are preserved.
- War and Georgia use square frames. Choose the column count, or select a photo and increase its square size. Larger frames occupy multiple square grid cells.
- Tai Yuan Road allows free dragging, corner resizing, rotation, overlapping, and layer order. Arrow keys move the selected photo; Shift + arrow moves it farther.
- **Opening view** previews the background and title. **Gallery** lets you work on the photographs directly.
- **Save changes** writes `alt/photography-layouts.json`. Refresh the portfolio to see the saved result. The renderer applies these settings to the first alternate photography page.
- **Undo**, **Redo**, and **Reset this project** let you recover earlier edits. Saving makes a backup of the previous settings in `.editor-backups/`.
- **Export settings** downloads a backup; **Import settings** loads one for review before saving.

The editor only serves on this computer. It does not publish to GitHub. Include `alt/photography-layouts.json` in your next website update when you want the saved layouts online.

If opened through the ordinary static server on port 4173, the editor provides settings download instead of direct file saving. Use port 4174 for the Save button.
