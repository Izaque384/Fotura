import { useI18n } from "./I18nProvider";
import { withLocalePath } from "../../lib/i18n";
import { APPROVED_MONTHLY_PRICES, formatPricingAmount } from "../../lib/pricing-markets";

export function isFreePlan(code?: string) {
  return code === "gratis" || code === "sem_plano";
}

export default function ExtrasPlanNotice({ profile = false }: { profile?: boolean }) {
  const { locale, t } = useI18n();
  const price = formatPricingAmount(APPROVED_MONTHLY_PRICES.BRL.essencial, "BRL", locale);
  return (
    <aside style={{ padding: 12, marginBlock: 12, borderRadius: "var(--ft-radius-card)", background: "var(--ft-surface-muted)", color: "var(--ft-text-secondary)", fontSize: 14, lineHeight: 1.5 }}>
      {profile && <>{t("Você já pode cadastrar sua chave PIX e o preço por foto.")} </>}
      {t("A venda de fotos extras via PIX está disponível a partir do plano Essencial")} ({price}/{t("mês")}).{" "}
      <a href={withLocalePath("/configuracoes?aba=planos", locale)} style={{ color: "var(--ft-accent-ink)", fontWeight: 600, textDecoration: "underline" }}>{t("Ver planos")}</a>
    </aside>
  );
}
