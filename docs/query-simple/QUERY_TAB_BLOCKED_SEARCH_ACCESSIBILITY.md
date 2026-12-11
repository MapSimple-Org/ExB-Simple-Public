# Why the Query tab explains a blocked Search the way it does

**Applies to:** QuerySimple r028.175 and later.
**Status:** built on `feature/query-required-wording`, awaiting review. Not merged.
**Reason for the change:** accessibility. Every decision below traces to WCAG 2.2 or to published form-design guidance.
**Full record:** `docs/specs/QUERY_REQUIRED_MARKER_BRIEF.md` (the report, research, reviews, rulings, tests and measurements). Screenshots: `docs/specs/QUERY_REQUIRED_MARKER_BRIEF-evidence/`.

This page is the short version: what changed, and why each change was made.

## The situation before

On the Query tab, Search will not run until at least one typed box has a value. Before r028.175 the widget told the user so in two ways:

1. **A "REQUIRED" tag** in capitals beside the first box.
2. **A popup** by the buttons when Search or Enter was pressed on an empty form.

Both had accessibility problems, and one of them was simply wrong.

| Problem | Who it affects |
|---|---|
| With two or more boxes, "REQUIRED" sat on the first box only. The rule is "fill in at least one", so the tag said something untrue. A user reported reading it as "the first box is mandatory". | Everyone |
| The tag was drawn with CSS, not real text. Assistive technology does not reliably read CSS-drawn text, and it disappears when a user overrides the page's styles. | Screen reader users; users with custom styles |
| The tag was not drawn at all when the first clause in the filter was hidden or had no label. | Everyone using such a query |
| The popup did not appear in some layouts. On iMap, pressing Search or Enter on an empty form showed nothing. | Everyone in those layouts |
| The popup appeared away from the boxes, in small text, and closed by itself. | Low-vision users, especially with screen magnification |
| The popup took keyboard focus out of the text box. | Keyboard users |
| "REQUIRED" in capitals reads as shouting to many people. | Everyone |

## What changed, and why

### 1. One sentence above the boxes, as real text

Whenever Search is blocked because the boxes are empty, a line of text sits above them:

- one typed box: **Enter a value to search**
- two or more typed boxes: **Enter at least one value to search**

It is there from the moment the form opens and goes as soon as any box has a value.

**Why:**
- **WCAG 3.3.2 Labels or Instructions.** When a form needs input in a particular way, the instruction has to be given. Technique G184 says to put it as text at the start of the group of fields it applies to.
- **WCAG 1.3.1 Info and Relationships.** Information shown visually has to be available in the page's real content. Real text is; CSS-drawn text may not be (the test in WCAG failure F87: turn the styles off and the information must still be there).
- **No single box is marked.** Usability research (Nielsen Norman Group, Baymard) finds that a marker on one field is read as "this field is mandatory". For a rule that any one box satisfies, the instruction belongs to the group, not to a box.
- **The wording follows GOV.UK's pattern:** an instruction that says what to do ("Enter ..."), short, in sentence case, with no jargon such as "field".

### 2. The boxes' group points at the sentence

The boxes already sit in a named group. While the sentence is shown, the group refers to it (`aria-describedby`), so assistive technology can read the rule when the user enters the group.

**Why:** WCAG 1.3.1, and technique ARIA1. Esri's own inputs cannot be modified, so the group is the place the instruction can be attached. Screen readers differ in how they read a group's description, so the visible sentence is the guarantee and this is an addition to it.

### 3. A blocked press is answered on screen, without relying on color

Until Search or Enter is pressed, the sentence is a quiet notice. When either is pressed on an empty form, the same sentence, in the same place, becomes an alert:

- bold text
- an outlined box with a pale fill
- one short shake, on that press and on each further one

It stays that way until a box has a value.

r028.175 also put a warning icon in front of the sentence. Adam removed it after his manual pass (r028.176): the box and the shake were enough, and two cues that are not color remain.

**Why:**
- **WCAG 3.3.1 Error Identification.** When an input error is detected, it has to be identified to the user in text. A press that silently does nothing fails the person who did not notice the notice.
- **WCAG 3.3.3 Error Suggestion.** The sentence says how to fix it.
- **WCAG 1.4.1 Use of Color.** Color must not be the only cue. The weight and the outline tell a color-blind user that something changed. The amber is an addition, not the signal.
- **Placement at the boxes.** Guidance (GOV.UK) puts an error at the thing the user has to fix, with the same words wherever it appears. The old popup sat by the buttons.

### 4. The popup is gone from this tab

The alert above replaces it.

**Why:** the alert is part of the form, so it is drawn in every layout, stays until the problem is fixed, and sits where the user is working. Removing the popup also means keyboard focus stays in the text box after a press.

### 5. The press is still announced to screen readers, once

Pressing Search or Enter on a blocked form sends the sentence to the widget's existing status region.

**Why:** WCAG 4.1.3 Status Messages. A status has to reach assistive technology without moving focus. The line itself is not a second live region, so the sentence is not read twice.

### 6. The shake respects "reduce motion"

The shake runs only when the user has not asked their system to reduce motion. Users who have get the bold text and the box, with no movement.

**Why:** WCAG 2.3.3 Animation from Interactions (a level AAA criterion, followed here because it costs nothing). The shake lasts 0.4 seconds and happens once per press, so it is also well inside WCAG 2.2.2 Pause, Stop, Hide.

### 7. Size, color and contrast

The sentence is 13px, the same as the box labels and the note above the filter, in amber `#b45309`.

**Why:** WCAG 1.4.3 Contrast (Minimum) asks for 4.5:1 for text this size. Measured:

| Text | Background | Ratio |
|---|---|---|
| The notice | the panel, `#fcf8f8` (measured in a test app) | 4.76:1 |
| The notice | white | 5.02:1 |
| The alert's text | its pale fill, `#fffbeb` | 4.84:1 |

These pass, without much to spare. A theme with a darker panel background should be checked. The old tag was 11px; 13px was chosen so a full sentence is not smaller than the text around it.

### 8. "Required" on the Spatial tab is no longer in capitals

The Spatial tab keeps its "Required" tags, because there each tagged item really is mandatory. The tag now reads **Required**, not REQUIRED. Same size, weight and color.

**Why:** capitals are harder to read and come across as shouting. The word does the job without them. This is a readability and tone choice; it is not required by a WCAG criterion.

## What did not change

- **When Search is blocked.** The rule is the same as before, so no existing app searches differently.
- **The Search button.** It stays focusable while unavailable (`aria-disabled`, not natively disabled), so a keyboard or screen reader user can reach it and get the explanation.
- **The Spatial tab's popups.** They use the same pattern as the popup removed here and should be checked in the same layouts. That is separate work.

## Known limits

- **This follows WCAG 2.2 guidance. It is not a claim of WCAG compliance.** Compliance is a statement about a whole product after an audit.
- **No standard covers "at least one of these is required".** None of the design systems or WCAG documents consulted has a pattern for it. The design is built from the nearest guidance.
- **Not every source could be read.** Material, Polaris, Atlassian, Adobe Spectrum and Apple's guidelines could not be opened during the research.
- **No screen reader has been run against it yet.** The attributes are verified by automated tests; what a screen reader says is on the manual test list.
- **A filter that contains a dropdown is never blocked,** and with everything empty it searches with no filter. That is unchanged and is outside this work.

## How it was checked

- **Automated tests** written by a separate author from the specification, before the code existed: 187 tests for this change, all passing. Two assertions were revised after an independent review: one followed a wrong sentence in the specification about where the line sits, and one guessed how a font size is written. Neither concerned the behavior described here.
- **In the running widget** at r028.175, in three test apps including the iMap layout: the notice, the alert after Enter and after a Search click, no popup, focus staying in the box, the line clearing on typing, and no shake with reduced motion set.

## Sources

WCAG 2.2 Understanding documents for success criteria 1.3.1, 1.4.1, 1.4.3, 2.2.2, 2.3.3, 3.3.1, 3.3.2, 3.3.3 and 4.1.3; WCAG techniques G83, G184 and ARIA1, and failure F87; the W3C WAI Forms tutorials (Instructions, Grouping Controls); the GOV.UK Design System (error message, validation, text input, button); Nielsen Norman Group on required fields and error messages; Baymard Institute on required and optional fields; the Microsoft Style Guide on naming text boxes. The research reports with links are summarized in the full record.
