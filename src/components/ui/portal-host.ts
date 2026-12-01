/**
 * Where a popup is drawn. Inside a phone app it goes into the app's own element, so it keeps the
 * app's theme and typeface; on the website it goes into <body> as before.
 */
export function portalHost(): HTMLElement {
  return document.querySelector<HTMLElement>("[data-app-kind]") ?? document.body;
}
