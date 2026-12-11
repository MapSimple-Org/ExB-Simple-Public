/**
 * Widget version number.
 * Base version matches Experience Builder version (1.20.0).
 * Release number increments on major changes (001, 002, 003, ...).
 * Minor version increments on smaller fixes between major releases (r015.1, r015.2, ...).
 * 
 * To increment:
 * - Major change: Update RELEASE_NUMBER (e.g., 015 -> 016) and reset MINOR_VERSION to 0
 * - Minor fix: Increment MINOR_VERSION (e.g., 1 -> 2) while keeping same RELEASE_NUMBER
 */
const BASE_VERSION = '1.20.0'
const RELEASE_NUMBER = '028' // Increment on major changes (001, 002, 003, ...)
const MINOR_VERSION = '177' // r028.177 typeahead: a box holding only spaces no longer starts a lookup, whatever the minimum is (BUG-SUGGEST-WHITESPACE-001); text with a real character is still counted and looked up as typed. Prev: r028.176 the blocked-line alert has no icon (W15): bold text, outlined box and the shake remain. Prev: r028.175 Query tab: a line above the boxes says why Search is blocked ("Enter a value to search" / "Enter at least one value to search"); the Required tag and the refusal popover are gone from this tab; Spatial tab tag is sentence case. Prev: r028.174 text case help text says the note appears above (it sits above the help paragraph). Prev: r028.173 typeahead list position: uses the Popper path when the input is inside a transformed ancestor (floating panel), and typing in a text box that is not the suggest target no longer opens the list. Prev: r028.172 text case warning restyled: panel text color with a yellow bar on the left (the r028.171 filled box was unreadable in the dark builder theme). Prev: r028.171 text case check in settings: the data is checked when a query's filter is opened, a note says whether the mode fits, Detect re-checks, Check all queries lists every query; nothing is saved without a click and the live app is unchanged. Prev: r028.170 text case mode per query.

export const WIDGET_VERSION = MINOR_VERSION && Number(MINOR_VERSION) > 0
  ? `${BASE_VERSION}-r${RELEASE_NUMBER}.${MINOR_VERSION}`
  : `${BASE_VERSION}-r${RELEASE_NUMBER}`

