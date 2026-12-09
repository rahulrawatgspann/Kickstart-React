import contentstack, { QueryOperation } from "@contentstack/delivery-sdk";
import ContentstackLivePreview, {
  IStackSdk,
} from "@contentstack/live-preview-utils";
import { getContentstackEndpoint, type ContentstackEndpoints } from "@contentstack/utils";
import type { Page, ProductApiConfiguration } from "./types";

const endpoints = getContentstackEndpoint(
  import.meta.env.VITE_CONTENTSTACK_REGION || "NA",
  "",
  true,
) as ContentstackEndpoints;
const branch = import.meta.env.VITE_CONTENTSTACK_BRANCH || "main";

export const hasContentstackConfig = Boolean(
  import.meta.env.VITE_CONTENTSTACK_API_KEY &&
    import.meta.env.VITE_CONTENTSTACK_DELIVERY_TOKEN &&
    import.meta.env.VITE_CONTENTSTACK_ENVIRONMENT,
);

const localeMap: Record<string, string> = {
  en: "en-us",
  fr: "fr",
  de: "de",
  es: "es",
};

export function getLocaleFromPath(pathname = window.location.pathname) {
  const localeKey = pathname.split("/")[1];
  return localeMap[localeKey] || "en-us";
}

const stack = hasContentstackConfig
  ? contentstack.stack({
      apiKey: import.meta.env.VITE_CONTENTSTACK_API_KEY,
      deliveryToken: import.meta.env.VITE_CONTENTSTACK_DELIVERY_TOKEN,
      environment: import.meta.env.VITE_CONTENTSTACK_ENVIRONMENT,
      branch,
      region: import.meta.env.VITE_CONTENTSTACK_REGION as any,
      host:
        import.meta.env.VITE_CONTENTSTACK_CONTENT_DELIVERY ||
        (endpoints.contentDelivery as string),
      live_preview: {
        enable: import.meta.env.VITE_CONTENTSTACK_PREVIEW === "true",
        preview_token: import.meta.env.VITE_CONTENTSTACK_PREVIEW_TOKEN,
        host:
          import.meta.env.VITE_CONTENTSTACK_PREVIEW_HOST ||
          (endpoints.preview as string),
      },
    })
  : undefined;

function getStack() {
  if (!stack) {
    throw new Error(
      "Contentstack is not configured. Set the required VITE_CONTENTSTACK_API_KEY, VITE_CONTENTSTACK_DELIVERY_TOKEN, and VITE_CONTENTSTACK_ENVIRONMENT variables.",
    );
  }
  return stack;
}

export function initLivePreview() {
  const configuredStack = getStack();
  ContentstackLivePreview.init({
    ssr: false,
    enable: import.meta.env.VITE_CONTENTSTACK_PREVIEW === "true",
    mode: "builder",
    stackSdk: configuredStack.config as IStackSdk,
    stackDetails: {
      apiKey: import.meta.env.VITE_CONTENTSTACK_API_KEY as string,
      environment: import.meta.env.VITE_CONTENTSTACK_ENVIRONMENT as string,
      branch,
      locale: getLocaleFromPath(),
    },
    clientUrlParams: {
      host:
        import.meta.env.VITE_CONTENTSTACK_CONTENT_APPLICATION ||
        (endpoints.application as string),
    },
    editButton: {
      enable: true,
      exclude: ["outsideLivePreviewPortal"],
    },
  });
}

export async function getPage(url: string, locale: string) {
  const result = await getStack()
    .contentType("page")
    .entry()
    .query()
    .where("url", QueryOperation.EQUALS, url)
    .addParams({ locale })
    .find<Page>();

  if (result.entries) {
    const entry = result.entries[0];

    if (entry && import.meta.env.VITE_CONTENTSTACK_PREVIEW === "true") {
      contentstack.Utils.addEditableTags(entry, "page", true, locale);
    }

    return entry;
  }
}

export async function getProductApiConfiguration(
  uid: string,
  locale: string,
) {
  const entry = await getStack()
    .contentType("product_api_configuration")
    .entry(uid)
    .locale(locale)
    .fetch<ProductApiConfiguration>();

  if (import.meta.env.VITE_CONTENTSTACK_PREVIEW === "true") {
    contentstack.Utils.addEditableTags(
      entry,
      "product_api_configuration",
      true,
      locale,
    );
  }

  return entry;
}

export async function getHeader(locale: string) {
  try {
    const result = await getStack()
      .contentType("header")
      .entry()
      .query()
      .where("title", QueryOperation.EQUALS, "Main Header")
      .addParams({ locale })
      .find();

    if (result.entries && result.entries.length > 0) {
      const entry = result.entries[0] as Parameters<
        typeof contentstack.Utils.addEditableTags
      >[0];

      if (import.meta.env.VITE_CONTENTSTACK_PREVIEW === "true") {
        contentstack.Utils.addEditableTags(entry, "header", true, locale);
      }

      return entry;
    }

    console.log("NO HEADER ENTRY FOUND");
    return undefined;
  } catch (error) {
    console.error("HEADER FETCH ERROR:", error);
    return undefined;
  }
}

export async function getFooter(locale: string) {
  try {
    const result = await getStack()
      .contentType("footer")
      .entry()
      .query()
      .addParams({ locale })
      .find();

    if (result.entries && result.entries.length > 0) {
      const entry = result.entries[0] as Parameters<
        typeof contentstack.Utils.addEditableTags
      >[0];

      if (import.meta.env.VITE_CONTENTSTACK_PREVIEW === "true") {
        contentstack.Utils.addEditableTags(entry, "footer", true, locale);
      }

      return entry;
    }

    console.log("NO FOOTER ENTRY FOUND");
    return undefined;
  } catch (error) {
    console.error("FOOTER FETCH ERROR:", error);
    return undefined;
  }
}
