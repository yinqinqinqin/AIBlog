import { Link, useParams } from "react-router-dom";
import ArticleCard from "@/components/ArticleCard";
import CategoryArticleDirectory from "@/components/CategoryArticleDirectory";
import FooterSection from "@/components/FooterSection";
import InterviewResourceToolCard, {
  type InterviewResourceToolKind,
} from "@/components/InterviewResourceToolCard";
import RevealOnView from "@/components/RevealOnView";
import SectionBadge from "@/components/SectionBadge";
import StudyPlanSystem from "@/components/StudyPlanSystem";
import Toolbox from "@/components/Toolbox";
import {
  getArticlesByCategory,
  getCategoryByKey,
  isCategoryKey,
  studyPlanSystem,
} from "@/data/blog";
import useEntryReady from "@/hooks/useEntryReady";

const knowledgeGroups: Array<{
  id: string;
  index: string;
  title: string;
  description: string;
  kinds: InterviewResourceToolKind[];
}> = [
  {
    id: "interview",
    index: "01",
    title: "面试",
    description: "技术美术真题、系统知识与答题训练",
    kinds: ["mihoyo", "ta100"],
  },
  {
    id: "performance",
    index: "02",
    title: "性能优化",
    description: "GPU 抓帧、瓶颈定位与移动端调优",
    kinds: ["gpu", "mobile"],
  },
  {
    id: "pipeline",
    index: "03",
    title: "资源管线",
    description: "资产规范、工具链与生产自动化",
    kinds: ["pipeline"],
  },
];

export default function CategoryPage() {
  const { categoryKey } = useParams();
  const entryReady = useEntryReady();

  if (!isCategoryKey(categoryKey)) {
    return (
      <main className="article-page article-page--missing">
        <div className="content-shell article-page__top">
          <div className="article-page__missing">
            <SectionBadge text="未找到分类" />
            <h1>当前分类不存在。</h1>
            <Link className="button button--primary" to="/">
              返回首页
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const category = getCategoryByKey(categoryKey);
  const categoryArticles = getArticlesByCategory(categoryKey);
  const isStudyPlanPage = categoryKey === "study-plan";

  const isToolsPage = categoryKey === "tools";
  const isKnowledgeBasePage = categoryKey === "knowledge-base";

  return (
    <div className="blog-page">
      <main className="category-page">
        <div className="content-shell category-page__top">
          <section className="category-page__hero">
            <div className="category-page__heading-copy">
              <h1><SectionBadge text={category?.label ?? ""} /></h1>
              <p>{category?.description}</p>
            </div>
            {!isStudyPlanPage && !isKnowledgeBasePage && !isToolsPage ? (
              <span className="category-page__count">{categoryArticles.length} 篇内容</span>
            ) : null}
          </section>

          {isToolsPage ? (
            <Toolbox />
          ) : isStudyPlanPage ? (
            <StudyPlanSystem plan={studyPlanSystem} />
          ) : isKnowledgeBasePage ? (
            <section className="tool-catalog" aria-label="知识库分类">
              {knowledgeGroups.map((group) => (
                <section className="tool-category" aria-labelledby={`tool-category-${group.id}`} key={group.id}>
                  <header className="tool-category__header">
                    <div className="tool-category__title">
                      <span aria-hidden="true">{group.index}</span>
                      <div>
                        <h2 id={`tool-category-${group.id}`}>{group.title}</h2>
                        <p>{group.description}</p>
                      </div>
                    </div>
                    <span className="tool-category__count">{group.kinds.length} 个条目</span>
                  </header>

                  <div className="tool-grid">
                    {group.kinds.map((kind, index) => (
                      <RevealOnView
                        className="article-card-motion"
                        delay={Math.min(index % 2, 1) * 0.06}
                        enabled={entryReady}
                        key={kind}
                      >
                        <InterviewResourceToolCard kind={kind} />
                      </RevealOnView>
                    ))}
                  </div>
                </section>
              ))}
            </section>
          ) : (
            <div className="category-page__catalog-layout">
              <CategoryArticleDirectory articles={categoryArticles} />
              <section className="article-grid">
                {categoryArticles.map((article, index) => (
                  <RevealOnView
                    className="article-card-motion"
                    delay={Math.min(index % 2, 1) * 0.06}
                    enabled={entryReady}
                    key={article.slug}
                  >
                    <ArticleCard article={article} />
                  </RevealOnView>
                ))}
              </section>
            </div>
          )}
        </div>
      </main>

      <FooterSection />
    </div>
  );
}
