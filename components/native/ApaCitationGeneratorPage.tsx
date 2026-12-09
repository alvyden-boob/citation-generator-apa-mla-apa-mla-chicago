import StyleToolPage from "./StyleToolPage";
import type { NativeRouteProps } from "./registry";

export default function ApaCitationGeneratorPage(props: NativeRouteProps) {
  return <StyleToolPage {...props} defaultStyle="apa" />;
}
