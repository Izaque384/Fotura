import { notFound } from "next/navigation";
import Studio from "./Studio";
export const metadata = {
  title: "Fotura · Prévia do estúdio",
  robots: { index: false, follow: false },
};
export default function Page() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return <Studio />;
}
