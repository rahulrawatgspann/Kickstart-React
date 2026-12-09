
import {
  getHeader,
  getFooter,
  getPage,
  getProductApiConfiguration,
  getLocaleFromPath,
  hasContentstackConfig,
  initLivePreview,
} from "./lib/contentstack";

import { useEffect, useState } from "react";
import { Page } from "./lib/types";

import ContentstackLivePreview, {
  VB_EmptyBlockParentClass,
} from "@contentstack/live-preview-utils";

import Header from "./components/Header";
import Footer from "./components/Footer";
import PageBlocks from "./PageBlocks";
import DynamicPage from "./pages/DynamicPage";
import ProductApiConfigurationPage from "./components/ProductApiConfigurationPage";
import type { ProductApiConfiguration } from "./lib/types";

const PRODUCT_API_CONFIGURATION_UID = "blt3967bd844af67a0d";

function App() {
  const [page, setPage] = useState<Page>();
  const [productApiConfiguration, setProductApiConfiguration] =
    useState<ProductApiConfiguration>();
  const [header, setHeader] = useState<any>();
  const [footer, setFooter] = useState<any>();
  const [loadError, setLoadError] = useState<string>();
  const [isLoading, setIsLoading] = useState(true);

  const getContent = async () => {
    try {
      const pathname = window.location.pathname;
      const locale = getLocaleFromPath(pathname);
      const pageUrl = pathname.replace(/^\/(en|fr|de|es)/, "") || "/";

      if (pageUrl === "/product") {
        const [productConfig, headerData, footerData] = await Promise.all([
          getProductApiConfiguration(PRODUCT_API_CONFIGURATION_UID, locale),
          getHeader(locale),
          getFooter(locale),
        ]);
        setProductApiConfiguration(productConfig);
        setHeader(headerData);
        setFooter(footerData);
        setLoadError(undefined);

        if ("setPageContext" in ContentstackLivePreview) {
          ContentstackLivePreview.setPageContext({
            entryUid: productConfig.uid || PRODUCT_API_CONFIGURATION_UID,
            contentTypeUid: "product_api_configuration",
          });
        }
        return;
      }

      const pageData = await getPage(pageUrl, locale);

      if (pageData && "setPageContext" in ContentstackLivePreview) {
        ContentstackLivePreview.setPageContext({
          entryUid: pageData.uid,
          contentTypeUid: "page",
        });
      }

      const headerData = await getHeader(locale);
      const footerData = await getFooter(locale);

      setPage(pageData);
      setHeader(headerData);
      setFooter(footerData);
      setLoadError(undefined);
    } catch (error) {
      console.error("CONTENT FETCH ERROR:", error);
      setLoadError(
        "Could not load page content. Check the Contentstack settings and browser console, then try again.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!hasContentstackConfig) return;

    queueMicrotask(() => {
      try {
        initLivePreview();
        ContentstackLivePreview.onEntryChange(getContent);
        void getContent();
      } catch (error) {
        console.error("CONTENTSTACK INITIALIZATION ERROR:", error);
        setLoadError("Could not initialize Contentstack. Check your settings.");
        setIsLoading(false);
      }
    });
  }, []);

  if (!hasContentstackConfig) {
    return (
      <main className="mx-auto max-w-2xl p-8">
        <h1 className="mb-4 text-3xl font-bold">Contentstack setup required</h1>
        <p className="mb-4">
          The app is running, but it cannot load content until the required
          Contentstack settings are added.
        </p>
        <ol className="list-inside list-decimal space-y-2">
          <li>Copy <code>.env.example</code> to <code>.env</code>.</li>
          <li>
            Set <code>VITE_CONTENTSTACK_API_KEY</code>,{" "}
            <code>VITE_CONTENTSTACK_DELIVERY_TOKEN</code>, and{" "}
            <code>VITE_CONTENTSTACK_ENVIRONMENT</code>.
          </li>
          <li>Restart the Vite dev server.</li>
        </ol>
      </main>
    );
  }

  if (isLoading) {
    return <main className="p-8" role="status">Loading page content...</main>;
  }

  if (loadError) {
    return (
      <main className="mx-auto max-w-2xl p-8">
        <h1 className="mb-4 text-3xl font-bold">Unable to display this page</h1>
        <p role="alert">{loadError}</p>
      </main>
    );
  }

  if (productApiConfiguration) {
    return (
      <>
        <Header data={header} />
        <main className="product-api-configuration-page">
          <section className="p-4">
            <ProductApiConfigurationPage config={productApiConfiguration} />
          </section>
        </main>
        <Footer data={footer} />
      </>
    );
  }
  return (
    <>
      <Header data={header} />
      <main className="max-w-(--breakpoint-md) mx-auto">
        <section className="p-4">
          {page?.title && (
            <h1
              className="text-4xl font-bold mb-4"
              {...(page?.$ && page.$.title)}
            >
              {page.title}
            </h1>
          )}

          {page?.description && (
            <p
              className="mb-4"
              {...(page?.$ && page.$.description)}
            >
              {page.description}
            </p>
          )}

          {page?.image && (
            <img
              className="mb-4"
              width={768}
              height={414}
              src={page.image.url}
              alt={page.image.title}
              {...(page?.image?.$ && page.image.$.url)}
            />
          )}

          {page?.rich_text && (
            <div
              {...(page?.$ && page.$.rich_text)}
              dangerouslySetInnerHTML={{
                __html: page.rich_text,
              }}
            />
          )}

          {/* Dynamic Page Content */}
          <div
            className={`space-y-8 max-w-full mt-4 ${!page?.blocks?.length ? VB_EmptyBlockParentClass : ""
              }`}
            {...(page?.$ && page.$.blocks)}
          >
            {page?.url === "/dynamic-page" ? (
              <DynamicPage page={page} />
            ) : (
              <PageBlocks page={page} />
            )}
          </div>
        </section>
      </main>
      {/* Footer */}
      <Footer data={footer} />
    </>
  );
}

export default App;