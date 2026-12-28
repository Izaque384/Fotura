import { notFound } from "next/navigation";
import Preview from "./Preview";
export const metadata = {
  title: "Fotura · Experiência de galeria",
  robots: { index: false, follow: false },
};
export default function Page() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return <Preview />;
}
