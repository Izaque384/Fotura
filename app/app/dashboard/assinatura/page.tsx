import { redirect } from "next/navigation";

export default async function AssinaturaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    if (value !== undefined)
      for (const v of [value].flat()) query.append(key, v);
  }
  query.set("aba", "planos");
  redirect("/configuracoes?" + query);
}
