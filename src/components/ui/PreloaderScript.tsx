import { preloaderInlineScript } from "@/shared/preloader";

const SCRIPT = preloaderInlineScript();

/** Must sit in <head>: decides before first paint so the overlay never flashes (docs/12 §1.2). */
export function PreloaderScript() {
  return <script dangerouslySetInnerHTML={{ __html: SCRIPT }} />;
}
