import StyleToolPage from "./StyleToolPage";
import type { NativeRouteProps } from "./registry";

export default function MlaCitationGeneratorPage(props: NativeRouteProps) {
  return <StyleToolPage {...props} defaultStyle="mla" />;
}
