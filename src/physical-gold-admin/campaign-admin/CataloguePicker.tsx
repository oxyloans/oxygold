import { useEffect, useRef, useState } from 'react';
import { Image } from 'lucide-react';
import {
  fetchMainCategories,
  fetchSubCategories,
  getAllProducts,
  getAllVariants,
} from '../services/adminService';
import {
  catalogueRows,
  id,
  message,
  price,
  productImage,
  record,
  records,
  refreshImage,
  string,
} from './eligibility';
import { Button } from './ui/button';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Input, Select } from './ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from './ui/table';

export type CatalogueSelection = {
  productId: number;
  variantId: number;
  productName: string;
  categoryName: string;
  subCategoryName: string;
  sku: string;
  metal: string;
  purity: string;
  weight: string;
  priceLabel: string;
  stock: string;
  image: string;
  variantLabel: string;
};

const loadCategories = () => fetchMainCategories('ACTIVE').then(catalogueRows);
const loadSubcategories = (key: string) =>
  fetchSubCategories(key).then(catalogueRows);
const loadProducts = (key: string) => getAllProducts(key).then(catalogueRows);
const loadVariants = (key: string) =>
  getAllVariants(key).then((value) => record(record(value).data));

function useCatalogue<T>(key: string, fetcher: (key: string) => Promise<T>) {
  const [result, setResult] = useState<{
    key: string;
    data?: T;
    error?: string;
  }>();
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!key) return;
    let current = true;
    fetcher(key).then(
      (data) => {
        if (current) setResult({ key, data });
      },
      (error) => {
        if (current) setResult({ key, error: message(error) });
      },
    );
    return () => {
      current = false;
    };
  }, [key, fetcher, attempt]);
  const active = key && result?.key === key ? result : undefined;
  return {
    data: active?.data,
    error: active?.error,
    loading: Boolean(key && !active),
    retry: () => {
      setResult(undefined);
      retry((value) => value + 1);
    },
  };
}

function Thumbnail({
  productId,
  initial,
}: {
  productId: number;
  initial: string;
}) {
  const [url, setUrl] = useState(initial);
  const tried = useRef(false);
  return (
    <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-lg bg-[#f1ebfa] text-[#6f5c9d]">
      {url ? (
        <img
          src={url}
          alt=""
          loading="lazy"
          className="h-full w-full object-contain"
          onError={() => {
            if (tried.current) {
              setUrl('');
              return;
            }
            tried.current = true;
            refreshImage(productId)
              .then((next) => setUrl(next || ''))
              .catch(() => setUrl(''));
          }}
        />
      ) : (
        <Image size={20} aria-hidden="true" />
      )}
    </span>
  );
}

export function CataloguePicker({
  label,
  disabled,
  onSelect,
}: {
  label: string;
  disabled?: boolean;
  onSelect: (item: CatalogueSelection) => void;
}) {
  const [parent, setParent] = useState('');
  const [parentName, setParentName] = useState('');
  const [child, setChild] = useState('');
  const [childName, setChildName] = useState('');
  const [search, setSearch] = useState('');
  const [productId, setProductId] = useState('');
  const parents = useCatalogue('catalogue', loadCategories);
  const children = useCatalogue(parent, loadSubcategories);
  const products = useCatalogue(child, loadProducts);
  const variants = useCatalogue(productId, loadVariants);
  const activeProducts = (products.data ?? []).filter(
    (row) => !row.status || row.status === 'ACTIVE',
  );
  const filtered = activeProducts.filter((row) =>
    string(row.name ?? row.productName)
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );
  const listed = activeProducts.find((row) => string(row.id) === productId);
  const variantProduct = record(variants.data?.productResponse);
  const variantRows = records(variants.data?.listVariantResponse);
  const productActive =
    listed?.status === 'ACTIVE' &&
    variantProduct.status === 'ACTIVE' &&
    id(variantProduct.id) === id(productId);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{label}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#3a2b56]">
              Category
            </label>
            <Select
              value={parent}
              disabled={disabled || parents.loading}
              onChange={(event) => {
                const next = event.target.value;
                const row = (parents.data ?? []).find(
                  (item) => string(item.id) === next,
                );
                setParent(next);
                setParentName(string(row?.name ?? row?.categoryName));
                setChild('');
                setChildName('');
                setProductId('');
              }}
            >
              <option value="">
                {parents.loading ? 'Loading categories…' : 'Choose a category'}
              </option>
              {(parents.data ?? [])
                .filter(
                  (row) =>
                    id(row.id) && (!row.status || row.status === 'ACTIVE'),
                )
                .map((row) => (
                  <option key={string(row.id)} value={string(row.id)}>
                    {string(row.name ?? row.categoryName)}
                  </option>
                ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#3a2b56]">
              Subcategory
            </label>
            <Select
              value={child}
              disabled={disabled || !parent || children.loading}
              onChange={(event) => {
                const next = event.target.value;
                const row = (children.data ?? []).find(
                  (item) => string(item.id) === next,
                );
                setChild(next);
                setChildName(string(row?.name ?? row?.categoryName));
                setProductId('');
              }}
            >
              <option value="">
                {children.loading
                  ? 'Loading subcategories…'
                  : 'Choose a subcategory'}
              </option>
              {(children.data ?? [])
                .filter((row) => id(row.id))
                .map((row) => (
                  <option key={string(row.id)} value={string(row.id)}>
                    {string(row.name ?? row.categoryName)}
                  </option>
                ))}
            </Select>
          </div>
          {child && (
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#3a2b56]">
                Find a product
              </label>
              <Input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search product name"
              />
            </div>
          )}
        </div>

        {(parents.error || children.error) && (
          <div
            className="flex items-center justify-between gap-2 rounded-lg border border-[#f3c4c4] bg-[#fff5f5] px-3 py-2 text-xs text-[#b42318]"
            role="alert"
          >
            <span>{parents.error || children.error}</span>
            <Button
              variant="outline"
              size="sm"
              onClick={parents.error ? parents.retry : children.retry}
            >
              Retry
            </Button>
          </div>
        )}

        {products.loading && (
          <p className="text-xs text-[#635a73]" role="status">
            Loading products…
          </p>
        )}
        {products.error && (
          <div
            className="flex items-center justify-between gap-2 rounded-lg border border-[#f3c4c4] bg-[#fff5f5] px-3 py-2 text-xs text-[#b42318]"
            role="alert"
          >
            <span>{products.error}</span>
            <Button variant="outline" size="sm" onClick={products.retry}>
              Retry
            </Button>
          </div>
        )}

        {!!filtered.length && (
          <div
            className="grid max-h-80 grid-cols-1 gap-2 overflow-y-auto p-0.5 sm:grid-cols-2 lg:grid-cols-3"
            aria-label="Products"
          >
            {filtered.map((row) => {
              const selected = productId === string(row.id);
              return (
                <button
                  key={string(row.id)}
                  type="button"
                  disabled={disabled}
                  aria-pressed={selected}
                  onClick={() => setProductId(string(row.id))}
                  className={`grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5 rounded-xl border p-2.5 text-left text-xs transition-colors cursor-pointer ${
                    selected
                      ? 'border-[#6339b4] bg-[#f3eefb] text-[#231b37]'
                      : 'border-[#e4ddef] bg-[#faf8fd] text-[#231b37] hover:border-[#cbb8ef]'
                  }`}
                >
                  <Thumbnail
                    productId={Number(row.id)}
                    initial={productImage(row)}
                  />
                  <span className="min-w-0">
                    <strong className="block truncate text-xs font-semibold">
                      {string(row.name ?? row.productName)}
                    </strong>
                    <small className="block truncate text-[11px] text-[#635a73]">
                      {childName || parentName}
                    </small>
                  </span>
                  <span className="text-xs font-semibold">
                    {price(row.price)}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {variants.loading && (
          <p className="text-xs text-[#635a73]" role="status">
            Loading variants…
          </p>
        )}
        {variants.error && (
          <div
            className="flex items-center justify-between gap-2 rounded-lg border border-[#f3c4c4] bg-[#fff5f5] px-3 py-2 text-xs text-[#b42318]"
            role="alert"
          >
            <span>{variants.error}</span>
            <Button variant="outline" size="sm" onClick={variants.retry}>
              Retry
            </Button>
          </div>
        )}

        {!!variantRows.length && (
          <div className="overflow-hidden rounded-xl border border-[#e4ddef]">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Select</TableHead>
                  <TableHead>Variant</TableHead>
                  <TableHead>SKU</TableHead>
                  <TableHead>Metal</TableHead>
                  <TableHead>Purity</TableHead>
                  <TableHead>Weight</TableHead>
                  <TableHead>Price</TableHead>
                  <TableHead>Stock</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {variantRows.map((row) => {
                  const variantId = id(row.id);
                  const product = { ...listed, ...variantProduct };
                  const selection: CatalogueSelection | null =
                    variantId && id(product.id)
                      ? {
                          productId: Number(product.id),
                          variantId,
                          productName: string(
                            product.name ?? product.productName,
                          ),
                          categoryName: parentName,
                          subCategoryName: childName,
                          sku: string(row.sku),
                          metal: string(
                            row.metal ||
                              product.metal ||
                              product.metalType ||
                              parentName,
                          ),
                          purity: string(row.purity),
                          weight: string(row.weight),
                          priceLabel: price(row.price),
                          stock: string(row.stockQuantity),
                          image: productImage(product),
                          variantLabel: string(
                            row.size || row.variantName || row.sku,
                          ),
                        }
                      : null;
                  return (
                    <TableRow key={string(row.id)}>
                      <TableCell>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={
                            disabled ||
                            !productActive ||
                            row.status !== 'ACTIVE' ||
                            !selection
                          }
                          onClick={() => selection && onSelect(selection)}
                        >
                          Use
                        </Button>
                      </TableCell>
                      <TableCell>
                        {string(row.size || row.variantName || row.sku)}
                      </TableCell>
                      <TableCell>{string(row.sku)}</TableCell>
                      <TableCell>{selection?.metal}</TableCell>
                      <TableCell>{string(row.purity)}</TableCell>
                      <TableCell>
                        {string(row.weight) ? `${string(row.weight)} g` : ''}
                      </TableCell>
                      <TableCell>{price(row.price)}</TableCell>
                      <TableCell>{string(row.stockQuantity)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
