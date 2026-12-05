import { preloaderInlineScript } from "@/shared/preloader";

/**
 * The video preloader (docs/12 §1.2), entirely in one inline script. Must sit in <head>: it
 * decides before first paint (no flash) and starts the video before the app's JS loads.
 */
export function PreloaderScript({ skipLabel }: { skipLabel: string }) {
  return <script dangerouslySetInnerHTML={{ __html: preloaderInlineScript(skipLabel) }} />;
}
