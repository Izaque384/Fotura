import { notFound } from "next/navigation";
import { published } from "../../../lib/portfolio.server";
import { Portfolio } from "../../components/Portfolio";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Portfólio · Fotura",
  robots: { index: false, follow: false },
};
export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const data = await published(slug);
  if (!data) notFound();
  return (
    <Portfolio
      profile={data.profile}
      works={data.list.map(({ title, key }) => ({
        title,
        key,
        image: "/api/portfolio/" + slug + "/" + key,
      }))}
    />
  );
}
