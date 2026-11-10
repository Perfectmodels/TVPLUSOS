import { ProductionModuleGate } from "@/components/production-module-gate";
import { CmsArticleEditor } from "@/components/cms-article-editor";

export default function NewCmsArticle() {
  return <ProductionModuleGate module="cms"><CmsArticleEditor /></ProductionModuleGate>;
}
