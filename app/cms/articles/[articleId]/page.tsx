import { ProductionModuleGate } from "@/components/production-module-gate";
import { CmsArticleEditor } from "@/components/cms-article-editor";

export default function EditCmsArticle({ params }: { params: { articleId: string } }) {
  return <ProductionModuleGate module="cms"><CmsArticleEditor articleId={params.articleId}/></ProductionModuleGate>;
}
