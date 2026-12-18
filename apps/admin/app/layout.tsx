import "@fontsource-variable/manrope";
import "./style.css";
import "./scripts.css";
import "./data.css";
export const metadata = {
  title: "ÓLÚ Studio | Auditions",
  robots: { index: false, follow: false },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
