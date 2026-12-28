"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "../../../lib/supabase-client";
import MenuFotografo from "../../MenuFotografo";
import { PortfolioEditor } from "../../components/PortfolioEditor";
import "./editor.css";

export default function PortfolioPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active = true;
    createClient().auth.getUser().then(({ data }) => {
      if (!active) return;
      if (data.user) setReady(true);
      else router.replace("/login");
    }).catch(() => { if (active) router.replace("/login"); });
    return () => { active = false; };
  }, [router]);

  return (
    <main className="mf-shift sn-portfolio" data-studio="portfolio">
      <MenuFotografo />
      <div className="sn-editor">
        {ready ? <PortfolioEditor standalone /> : <p role="status">Carregando portfólio…</p>}
      </div>
    </main>
  );
}
