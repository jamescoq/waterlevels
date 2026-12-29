/**
 * Click handler of a real link that acts on the page instead; a click asking for a new tab or
 * window is left to the browser.
 */
export const inPlace = (act: () => void) => (event: MouseEvent) => {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  act();
};
