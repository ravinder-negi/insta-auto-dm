import type { Metadata } from "next";
import { fontVariables } from "./fonts";
import { getAppAccentColor } from "@/lib/settings/accentColor";
import { buildBrandCssVars } from "@/lib/utils/color";
import "./globals.css";

export const metadata: Metadata = {
  title: "DMLink",
  description: "Automatically DM Instagram commenters who use a keyword.",
};

/** Overrides the --color-brand-* defaults in globals.css with the
 *  app's configured accent color — see src/lib/utils/color.ts. */
function brandRampStyle(accent: string) {
  const vars = buildBrandCssVars(accent);
  const declarations = Object.entries(vars)
    .map(([name, value]) => `${name}: ${value};`)
    .join("\n");
  return `:root{${declarations}}`;
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const accentColor = await getAppAccentColor();

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${fontVariables} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <style
          id="brand-color"
          dangerouslySetInnerHTML={{
            __html: brandRampStyle(accentColor),
          }}
        />
        {children}
      </body>
    </html>
  );
}
