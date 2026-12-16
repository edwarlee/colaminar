import "@fontsource-variable/instrument-sans";
import "@fontsource-variable/newsreader/standard.css";
import "katex/dist/katex.min.css";
import "@/design/tokens.css";
import "@/design/components.css";
import { AppearanceProvider } from "@/design/appearance";
import { boot } from "@/design/boot";
import { LanguageProvider } from "@/product/i18n";

export const metadata = {
  title: "Colaminar",
  icons: { icon: "/design/colaminar.svg" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: boot }} />
      </head>
      <body>
        <AppearanceProvider>
          <LanguageProvider>{children}</LanguageProvider>
        </AppearanceProvider>
      </body>
    </html>
  );
}
