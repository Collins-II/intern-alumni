import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "InternAlumni | Your next chapter",
  description: "Stay connected, share your story, and find opportunities with the InternAlumni community.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return <html lang="en"><body>{children}</body></html>;
}
