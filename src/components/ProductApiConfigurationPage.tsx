import { useEffect, useMemo, useState } from "react";
import type { ProductApiConfiguration } from "../lib/types";

interface ProductApiConfigurationPageProps {
  config: ProductApiConfiguration;
}

interface FakeStoreProduct {
  id: number;
  title: string;
  price: number;
  description: string;
  image: string;
  category?: string;
}

interface PriceRange {
  id: string;
  min: number;
  max: number;
}

function formatPrice(price: number): string {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: "USD",
  }).format(price);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseProduct(value: unknown): FakeStoreProduct | undefined {
  if (
    !isRecord(value) ||
    typeof value.id !== "number" ||
    typeof value.title !== "string" ||
    typeof value.price !== "number" ||
    typeof value.description !== "string"
  ) {
    return undefined;
  }

  const image =
    typeof value.image === "string"
      ? value.image
      : typeof value.thumbnail === "string"
        ? value.thumbnail
        : Array.isArray(value.images)
          ? value.images.find(
              (candidate): candidate is string => typeof candidate === "string",
            )
          : undefined;

  if (!image) return undefined;

  return {
    id: value.id,
    title: value.title,
    price: value.price,
    description: value.description,
    image,
    category: typeof value.category === "string" ? value.category : undefined,
  };
}

function parseProducts(payload: unknown): FakeStoreProduct[] {
  const items = Array.isArray(payload)
    ? payload
    : isRecord(payload) && Array.isArray(payload.products)
      ? payload.products
      : undefined;

  if (!items) {
    throw new Error("The products API returned an unexpected response.");
  }

  const products = items.map(parseProduct);
  if (products.some((product) => !product)) {
    throw new Error("The products API returned an unexpected product.");
  }

  return products.filter((product): product is FakeStoreProduct => product !== undefined);
}

const ProductApiConfigurationPage = ({
  config,
}: ProductApiConfigurationPageProps) => {
  const [result, setResult] = useState<{
    url?: string;
    products: FakeStoreProduct[];
    error?: string;
  }>({ products: [] });
  const [selectedCategories, setSelectedCategories] = useState<Set<string>>(
    new Set(),
  );
  const [selectedPriceRanges, setSelectedPriceRanges] = useState<Set<string>>(
    new Set(),
  );
  const [filtersExpanded, setFiltersExpanded] = useState(true);
  const [selectedProduct, setSelectedProduct] =
    useState<FakeStoreProduct | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [priceSortOrder, setPriceSortOrder] = useState<
    "default" | "price-asc" | "price-desc"
  >("default");
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    if (!config.api_url) return;

    const controller = new AbortController();
    fetch(config.api_url, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`The products API returned HTTP ${response.status}.`);
        }
        return response.json();
      })
      .then((payload: unknown) =>
        setResult({ url: config.api_url, products: parseProducts(payload) }),
      )
      .catch((fetchError: unknown) => {
        if (fetchError instanceof Error && fetchError.name === "AbortError") return;
        console.error("PRODUCT API CONFIGURATION FETCH ERROR:", fetchError);
        setResult({
          url: config.api_url,
          products: [],
          error:
            "The configured API could not be loaded from the browser. Update the Contentstack api_url to https://dummyjson.com/products?limit=30 (or use an API that allows browser CORS requests), then refresh.",
        });
      });

    return () => controller.abort();
  }, [config.api_url]);

  const isLoading = Boolean(config.api_url) && result.url !== config.api_url;
  const error = config.api_url
    ? result.url === config.api_url
      ? result.error
      : undefined
    : "A product API URL has not been configured.";
  const products = useMemo(
    () => (result.url === config.api_url ? result.products : []),
    [config.api_url, result],
  );
  const categories = useMemo(
    () =>
      [...new Set(products.map((product) => product.category || "Other"))].sort(
        (first, second) => first.localeCompare(second),
      ),
    [products],
  );
  const priceRanges = useMemo<PriceRange[]>(() => {
    const uniquePrices = [...new Set(products.map((product) => product.price))]
      .sort((first, second) => first - second);
    const rangeCount = Math.min(4, uniquePrices.length);

    return Array.from({ length: rangeCount }, (_, index) => {
      const start = Math.floor((index * uniquePrices.length) / rangeCount);
      const end = Math.floor(((index + 1) * uniquePrices.length) / rangeCount) - 1;
      const min = uniquePrices[start];
      const max = uniquePrices[end];

      return { id: `${min}-${max}`, min, max };
    });
  },
    [products],
  );
  const filteredProducts = useMemo(
    () => {
      const normalizedSearch = searchTerm.trim().toLocaleLowerCase();
      const filtered = products.filter(
        (product) =>
          (!normalizedSearch ||
            `${product.title} ${product.description} ${product.category || ""}`
              .toLocaleLowerCase()
              .includes(normalizedSearch)) &&
          (selectedCategories.size === 0 ||
            selectedCategories.has(product.category || "Other")) &&
          (selectedPriceRanges.size === 0 ||
            priceRanges.some(
              (range) =>
                selectedPriceRanges.has(range.id) &&
                product.price >= range.min &&
                product.price <= range.max,
            )),
      );

      if (priceSortOrder === "price-asc") {
        filtered.sort((first, second) => first.price - second.price);
      } else if (priceSortOrder === "price-desc") {
        filtered.sort((first, second) => second.price - first.price);
      }

      return filtered;
    },
    [
      products,
      priceRanges,
      priceSortOrder,
      searchTerm,
      selectedCategories,
      selectedPriceRanges,
    ],
  );
  const productsPerPage = 10;
  const totalPages = Math.ceil(filteredProducts.length / productsPerPage);
  const pageWindowStart = Math.max(
    1,
    Math.min(currentPage - 1, totalPages - 3),
  );
  const pageNumbers = Array.from(
    { length: Math.min(4, totalPages) },
    (_, index) => pageWindowStart + index,
  );
  const pageStart = (currentPage - 1) * productsPerPage;
  const visibleProducts = filteredProducts.slice(
    pageStart,
    pageStart + productsPerPage,
  );

  const toggleCategory = (category: string) => {
    setCurrentPage(1);
    setSelectedCategories((current) => {
      const next = new Set(current);
      if (next.has(category)) next.delete(category);
      else next.add(category);
      return next;
    });
  };

  const togglePriceRange = (rangeId: string) => {
    setCurrentPage(1);
    setSelectedPriceRanges((current) => {
      const next = new Set(current);
      if (next.has(rangeId)) next.delete(rangeId);
      else next.add(rangeId);
      return next;
    });
  };

  const hasActiveFilters =
    selectedCategories.size > 0 ||
    selectedPriceRanges.size > 0;

  const clearFilters = () => {
    setSelectedCategories(new Set());
    setSelectedPriceRanges(new Set());
    setCurrentPage(1);
  };

  return (
    <section className="product-catalog">
      <h1 className="product-catalog__title">
        {config.page_heading || config.title || "Products"}
      </h1>
      {isLoading && <p role="status">Loading products...</p>}
      {error && (
        <p className="product-api-block__error" role="alert">
          {error}
        </p>
      )}
      {!isLoading && !error && (
        <div className="product-catalog__layout">
          <aside className="product-catalog__filters">
            <div className="product-catalog__filters-heading">
              <span className="product-catalog__filter-icon" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
              <h2>Filters</h2>
            </div>
            <button
              className="product-catalog__collapse"
              type="button"
              aria-expanded={filtersExpanded}
              onClick={() => setFiltersExpanded((expanded) => !expanded)}
            >
              {filtersExpanded ? "Collapse All" : "Expand All"}
              <span aria-hidden="true">{filtersExpanded ? "-" : "+"}</span>
            </button>
            {filtersExpanded && (
              <fieldset className="product-catalog__filter-group">
                <legend>
                  Filter by Category
                  <span aria-hidden="true">-</span>
                </legend>
                {categories.map((category) => (
                  <label
                    className="product-catalog__checkbox"
                    key={category}
                  >
                    <input
                      type="checkbox"
                      checked={selectedCategories.has(category)}
                      onChange={() => toggleCategory(category)}
                    />
                    <span>{category}</span>
                  </label>
                ))}
              </fieldset>
            )}
            {filtersExpanded && (
              <fieldset className="product-catalog__filter-group">
                <legend>Filter by Price</legend>
                {priceRanges.map((range) => (
                  <label
                    className="product-catalog__checkbox"
                    key={range.id}
                  >
                    <input
                      type="checkbox"
                      checked={selectedPriceRanges.has(range.id)}
                      onChange={() => togglePriceRange(range.id)}
                    />
                    <span>
                      {range.min === range.max
                        ? formatPrice(range.min)
                        : `${formatPrice(range.min)} - ${formatPrice(range.max)}`}
                    </span>
                  </label>
                ))}
              </fieldset>
            )}
            {filtersExpanded && hasActiveFilters && (
              <button
                className="product-catalog__clear"
                type="button"
                onClick={clearFilters}
              >
                Clear filters
              </button>
            )}
          </aside>

          <div className="product-catalog__results">
            <div className="product-catalog__toolbar">
              <h2 className="product-catalog__count">
                Showing {visibleProducts.length} of {filteredProducts.length}{" "}
                products
              </h2>
              <label className="product-catalog__search">
                <span className="sr-only">Search products</span>
                <input
                  type="search"
                  value={searchTerm}
                  placeholder="Search products..."
                  onChange={(event) => {
                    setSearchTerm(event.currentTarget.value);
                    setCurrentPage(1);
                  }}
                />
              </label>
              <label className="product-catalog__sort">
                <span>Sort by price</span>
                <select
                  value={priceSortOrder}
                  onChange={(event) => {
                    const value = event.currentTarget.value;
                    setPriceSortOrder(
                      value === "price-asc" || value === "price-desc"
                        ? value
                        : "default",
                    );
                    setCurrentPage(1);
                  }}
                >
                  <option value="default">Default order</option>
                  <option value="price-asc">Price: Low to High</option>
                  <option value="price-desc">Price: High to Low</option>
                </select>
              </label>
            </div>
            {visibleProducts.length === 0 ? (
              <p>No products match your search and filters.</p>
            ) : (
              <div className="product-catalog__grid">
                {visibleProducts.map((product) => (
                  <article className="product-catalog__card" key={product.id}>
                    <div className="product-catalog__image-wrap">
                      <img
                        className="product-catalog__image"
                        src={product.image}
                        alt={product.title}
                        loading="lazy"
                      />
                    </div>
                    <div className="product-catalog__card-content">
                      <h3>{product.title}</h3>
                      <p className="product-catalog__description">
                        {product.description}
                      </p>
                      <p className="product-catalog__price">
                        {new Intl.NumberFormat(undefined, {
                          style: "currency",
                          currency: "USD",
                        }).format(product.price)}
                      </p>
                      <button
                        className="product-catalog__details-button"
                        type="button"
                        onClick={() => setSelectedProduct(product)}
                      >
                        View Details
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
            {totalPages > 1 && (
              <nav
                className="product-catalog__pagination"
                aria-label="Product pages"
              >
                <button
                  className="product-catalog__page-step product-catalog__page-step--previous"
                  type="button"
                  disabled={currentPage === 1}
                  onClick={() => setCurrentPage((page) => page - 1)}
                >
                  <span aria-hidden="true">←</span> Previous
                </button>
                <div className="product-catalog__page-numbers" aria-live="polite">
                  {pageWindowStart > 2 && (
                    <>
                      <button
                        type="button"
                        aria-label="Go to page 1"
                        onClick={() => setCurrentPage(1)}
                      >
                        1
                      </button>
                      <span aria-hidden="true">...</span>
                    </>
                  )}
                  {pageNumbers.map((page) => (
                    <button
                      type="button"
                      key={page}
                      aria-label={`Go to page ${page}`}
                      aria-current={currentPage === page ? "page" : undefined}
                      className={
                        currentPage === page
                          ? "product-catalog__page-number--active"
                          : undefined
                      }
                      onClick={() => setCurrentPage(page)}
                    >
                      {page}
                    </button>
                  ))}
                  {pageWindowStart + pageNumbers.length <= totalPages && (
                    <span aria-label="More pages">...</span>
                  )}
                </div>
                <button
                  className="product-catalog__page-step product-catalog__page-step--next"
                  type="button"
                  disabled={currentPage === totalPages}
                  onClick={() => setCurrentPage((page) => page + 1)}
                >
                  Next <span aria-hidden="true">→</span>
                </button>
              </nav>
            )}
          </div>
        </div>
      )}

      {selectedProduct && (
        <div className="product-catalog__dialog-backdrop">
          <section
            className="product-catalog__dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="product-catalog-dialog-title"
          >
            <button
              className="product-catalog__dialog-close"
              type="button"
              aria-label="Close product details"
              onClick={() => setSelectedProduct(null)}
            >
              Close
            </button>
            <img
              className="product-catalog__dialog-image"
              src={selectedProduct.image}
              alt={selectedProduct.title}
            />
            <div>
              <h2 id="product-catalog-dialog-title">
                {selectedProduct.title}
              </h2>
              {selectedProduct.category && (
                <p className="product-catalog__dialog-category">
                  {selectedProduct.category}
                </p>
              )}
              <p>{selectedProduct.description}</p>
              <p className="product-catalog__price">
                {new Intl.NumberFormat(undefined, {
                  style: "currency",
                  currency: "USD",
                }).format(selectedProduct.price)}
              </p>
            </div>
          </section>
        </div>
      )}
    </section>
  );
};

export default ProductApiConfigurationPage;
