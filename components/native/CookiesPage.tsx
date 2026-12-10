import type { NativeRouteProps } from "./registry";
import LegalDoc from "./LegalDoc";

export default function CookiesPage({ content }: NativeRouteProps) {
  return <LegalDoc content={content} />;
}
