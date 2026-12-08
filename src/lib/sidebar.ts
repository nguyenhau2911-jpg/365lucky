/**
 * When the desktop sidebar is folded to icons.
 *
 * Your own choice always wins. With no choice saved, the sidebar folds by itself on narrower windows (below 1280px) so
 * the page keeps enough room for the cards, and opens again on wider ones. The two limits are a little apart (1280 to
 * go down, 1296 to go up), so a window sitting right on the edge does not flip back and forth.
 */
export type SidebarChoice = 'auto' | 'collapsed' | 'expanded'

/** Below this window width the sidebar folds by itself. */
export const AUTO_COLLAPSE_BELOW = 1280
/** From this window width a sidebar that folded by itself opens again. */
export const AUTO_EXPAND_FROM = 1296

/** What was saved: "1" is folded, "0" is open (both are written when you press the button); anything else is no choice yet. */
export function parseSidebarChoice(raw: string | null): SidebarChoice {
  if (raw === '1') return 'collapsed'
  if (raw === '0') return 'expanded'
  return 'auto'
}

export function sidebarChoiceValue(choice: Exclude<SidebarChoice, 'auto'>): string {
  return choice === 'collapsed' ? '1' : '0'
}

/** The automatic state for the current window width, given the previous automatic state (this is what stops flicker). */
export function nextAutoCollapsed(previous: boolean, width: number): boolean {
  if (width < AUTO_COLLAPSE_BELOW) return true
  if (width >= AUTO_EXPAND_FROM) return false
  return previous
}

/** Whether the sidebar shows as icons only. */
export function effectiveCollapsed(choice: SidebarChoice, auto: boolean): boolean {
  return choice === 'auto' ? auto : choice === 'collapsed'
}
