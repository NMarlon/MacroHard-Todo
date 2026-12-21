import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

// A release bundle can compile successfully while React Native and Zustand
// resolve different React dispatchers. Inspect Metro's actual module graph.
export function checkMobileReact(sources) {
  const runtimes = new Set(
    sources.map(path => path.replaceAll("\\", "/"))
      .filter(path => /(?:^|\/)react\/cjs\/react\.production(?:\.min)?\.js$/.test(path)),
  );
  if (runtimes.size !== 1) {
    throw new Error("Expected one production React runtime, found " +
      runtimes.size + "\n" + [...runtimes].join("\n"));
  }
  return [...runtimes][0];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = process.argv[2] ??
    "apps/mobile/android/app/build/generated/sourcemaps/react/release/index.android.bundle.map";
  console.log("React runtime:", checkMobileReact(JSON.parse(readFileSync(file, "utf8")).sources));
}
