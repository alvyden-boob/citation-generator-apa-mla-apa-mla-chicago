import type { NativeRouteProps } from "./registry";
import LegalDoc from "./LegalDoc";

export default function TermsPage({ content }: NativeRouteProps) {
  return <LegalDoc content={content} />;
}
