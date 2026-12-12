import { publicCoverFont } from "../components/PublicProjectHero";
import GalleryPilot from "./GalleryPilot";

export const metadata = {
  title: "Marina & Rafael · Prévia da galeria Fotura",
  robots: { index: false, follow: false },
};

export default function GalleryPreview() {
  return (
    <div className={publicCoverFont.variable} data-no-i18n="" lang="pt-BR">
      <GalleryPilot />
    </div>
  );
}
