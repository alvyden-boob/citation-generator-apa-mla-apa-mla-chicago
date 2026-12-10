import type { NativeRouteProps } from "./registry";
import LegalDoc from "./LegalDoc";

export default function PrivacyPage({ content }: NativeRouteProps) {
  return <LegalDoc content={content} />;
}
