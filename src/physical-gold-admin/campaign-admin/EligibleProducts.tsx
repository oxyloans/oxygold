import { useEffect, useRef, useState } from 'react';
import { Check, Image, Plus, Trash2 } from 'lucide-react';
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
  number,
  price,
  productImage,
  record,
  records,
  refreshImage,
  string,
  variantKey,
  type CatalogueVariantChoice,
} from './eligibility';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from './ui/card';
import { Input, Select } from './ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from './ui/table';

const loadCategories = () => fetchMainCategories('ACTIVE').then(catalogueRows);
const loadSubcategories = (key: string) =>
  fetchSubCategories(key).then(catalogueRows);
const loadProducts = (key: string) =>
  getAllProducts(key).then((response) =>
    catalogueRows(response).filter((product) => product.status === 'ACTIVE'),
  );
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

export function CatalogueThumbnail({
  productId,
  initial,
}: {
  productId: number | null;
  initial: string;
}) {
  const [url, setUrl] = useState(initial);
  const [shouldRefresh, setShouldRefresh] = useState(
    !initial && Boolean(productId),
  );
  const tried = useRef(false);

  useEffect(() => {
    setUrl(initial);
    tried.current = false;
    setShouldRefresh(!initial && Boolean(productId));
  }, [initial, productId]);

  useEffect(() => {
    if (!shouldRefresh || !productId) return;
    let current = true;
    refreshImage(productId).then((next) => {
      if (current) {
        tried.current = true;
        setUrl(next);
        setShouldRefresh(false);
      }
    });
    return () => {
      current = false;
    };
  }, [productId, shouldRefresh]);

  return (
    <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-lg bg-[#f1ebfa] text-[#6f5c9d]">
      {url ? (
        <img
          src={url}
          alt=""
          loading="lazy"
          className="h-full w-full object-contain"
          onError={() => {
            setUrl('');
            if (!tried.current && productId) setShouldRefresh(true);
          }}
        />
      ) : (
        <Image size={20} aria-hidden="true" />
      )}
    </span>
  );
}

interface CatalogueVariantPickerProps {
  mode: 'multi' | 'single';
  title: string;
  description?: string;
  disabled?: boolean;
  selected?: CatalogueVariantChoice[];
  onChangeSelected?: (items: CatalogueVariantChoice[]) => void;
  onPickSingle?: (item: CatalogueVariantChoice) => void;
}

export function CatalogueVariantPicker({
  mode,
  title,
  description,
  disabled = false,
  selected = [],
  onChangeSelected,
  onPickSingle,
}: CatalogueVariantPickerProps) {
  const [categorySearch, setCategorySearch] = useState('');
  const [parentId, setParentId] = useState('');
  const [parentName, setParentName] = useState('');
  const [subId, setSubId] = useState('');
  const [subName, setSubName] = useState('');
  const [productSearch, setProductSearch] = useState('');
  const [selectedProductId, setSelectedProductId] = useState('');
  const [selectedProductName, setSelectedProductName] = useState('');
  const [selectedProductImg, setSelectedProductImg] = useState('');

  const parents = useCatalogue('catalogue-parents', loadCategories);
  const children = useCatalogue(parentId, loadSubcategories);
  const effectiveCategoryId = subId || parentId;
  const products = useCatalogue(effectiveCategoryId, loadProducts);
  const variants = useCatalogue(selectedProductId, loadVariants);

  const parentOptions = (parents.data ?? [])
    .filter((row) => id(row.id) && (!row.status || row.status === 'ACTIVE'))
    .map((row) => ({
      value: string(row.id),
      label: string(row.name ?? row.categoryName),
    }))
    .filter((opt) =>
      opt.label.toLowerCase().includes(categorySearch.trim().toLowerCase()),
    );

  const childOptions = (children.data ?? [])
    .filter((row) => id(row.id) && (!row.status || row.status === 'ACTIVE'))
    .map((row) => ({
      value: string(row.id),
      label: string(row.name ?? row.categoryName),
    }));

  const productList = (products.data ?? []).filter((row) => {
    if (!id(row.id)) return false;
    const name = string(row.name ?? row.productName).toLowerCase();
    return (
      !productSearch.trim() ||
      name.includes(productSearch.trim().toLowerCase())
    );
  });

  const variantPayload = variants.data ?? {};
  const variantRows = records(
    variantPayload.listVariantResponse ??
      variantPayload.variants ??
      variantPayload.productVariants ??
      [],
  );
  const selectedKeys = new Set(selected.map(variantKey));

  function buildChoice(
    v: Record<string, unknown>,
  ): CatalogueVariantChoice | null {
    const productId = id(selectedProductId);
    const variantId = id(v.id ?? v.variantId);
    if (!productId || !variantId) return null;
    const livePrice = number(v.finalPrice ?? v.price ?? v.currentPrice);
    const stock = number(
      v.stockQuantity ?? v.availableStock ?? v.quantity,
    );
    const weight = string(v.weight ?? v.weightGrams);
    const size = string(v.size);
    return {
      productId,
      variantId,
      categoryName: parentName,
      subCategoryName: subName,
      productName:
        selectedProductName ||
        string(variantPayload.productName ?? variantPayload.name),
      variantLabel:
        size ||
        (weight ? `${weight}g` : string(v.stockKeepingUnit ?? v.sku)),
      sku: string(v.stockKeepingUnit ?? v.sku),
      metal: string(v.metal ?? v.metalType ?? parentName),
      purity: string(v.purity),
      weight,
      price: Number.isFinite(livePrice) ? livePrice : null,
      stock: Number.isFinite(stock) ? stock : null,
      status: string(v.status) || 'ACTIVE',
      image: selectedProductImg || productImage(variantPayload),
    };
  }

  function toggleMulti(choice: CatalogueVariantChoice) {
    if (!onChangeSelected) return;
    const key = variantKey(choice);
    if (selectedKeys.has(key)) {
      onChangeSelected(selected.filter((item) => variantKey(item) !== key));
    } else {
      onChangeSelected([...selected, choice]);
    }
  }

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>{title}</CardTitle>
          {description && (
            <CardDescription className="mt-1">{description}</CardDescription>
          )}
        </div>
        {mode === 'multi' && <Badge>{selected.length} selected</Badge>}
      </CardHeader>

      <CardContent className="space-y-4">
        {!disabled && (
          <>
            <div
              className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
              role="group"
              aria-label="Catalogue hierarchy"
            >
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#3a2b56]">
                  Search Category
                </label>
                <Input
                  type="search"
                  value={categorySearch}
                  onChange={(e) => setCategorySearch(e.target.value)}
                  placeholder="Filter categories…"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#3a2b56]">
                  Category
                </label>
                <Select
                  value={parentId}
                  disabled={parents.loading}
                  onChange={(e) => {
                    const next = e.target.value;
                    setParentId(next);
                    const found = (parents.data ?? []).find(
                      (r) => string(r.id) === next,
                    );
                    setParentName(string(found?.name ?? found?.categoryName));
                    setSubId('');
                    setSubName('');
                    setSelectedProductId('');
                  }}
                >
                  <option value="">
                    {parents.loading
                      ? 'Loading categories…'
                      : 'Choose category'}
                  </option>
                  {parentOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Select>
              </div>

              {parentId && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#3a2b56]">
                    Subcategory
                  </label>
                  <Select
                    value={subId}
                    disabled={children.loading || childOptions.length === 0}
                    onChange={(e) => {
                      const next = e.target.value;
                      setSubId(next);
                      const found = (children.data ?? []).find(
                        (r) => string(r.id) === next,
                      );
                      setSubName(string(found?.name ?? found?.categoryName));
                      setSelectedProductId('');
                    }}
                  >
                    <option value="">
                      {children.loading
                        ? 'Loading subcategories…'
                        : childOptions.length
                          ? 'Choose subcategory'
                          : 'No subcategories'}
                    </option>
                    {childOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </Select>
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

            {effectiveCategoryId && (
              <div className="space-y-3">
                <div className="max-w-sm space-y-1.5">
                  <label className="block text-xs font-semibold text-[#3a2b56]">
                    Search Products
                  </label>
                  <Input
                    type="search"
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder="Filter products in selected category…"
                  />
                </div>

                {products.loading && (
                  <p className="text-xs text-[#635a73]">Loading products…</p>
                )}
                {products.error && (
                  <div
                    className="flex items-center justify-between gap-2 rounded-lg border border-[#f3c4c4] bg-[#fff5f5] px-3 py-2 text-xs text-[#b42318]"
                    role="alert"
                  >
                    <span>{products.error}</span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={products.retry}
                    >
                      Retry
                    </Button>
                  </div>
                )}

                {!products.loading && productList.length > 0 && (
                  <div className="grid max-h-80 grid-cols-1 gap-2 overflow-y-auto p-0.5 sm:grid-cols-2 lg:grid-cols-3">
                    {productList.map((prod) => {
                      const pid = id(prod.id)!;
                      const pname = string(prod.name ?? prod.productName);
                      const img = productImage(prod);
                      const active = selectedProductId === String(pid);
                      return (
                        <button
                          key={pid}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            setSelectedProductId(String(pid));
                            setSelectedProductName(pname);
                            setSelectedProductImg(img);
                          }}
                          className={`grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5 rounded-xl border p-2.5 text-left text-xs transition-colors cursor-pointer ${
                            active
                              ? 'border-[#6339b4] bg-[#f3eefb] text-[#231b37]'
                              : 'border-[#e4ddef] bg-[#faf8fd] text-[#231b37] hover:border-[#cbb8ef]'
                          }`}
                        >
                          <CatalogueThumbnail productId={pid} initial={img} />
                          <div className="min-w-0">
                            <strong className="block truncate text-xs font-semibold">
                              {pname}
                            </strong>
                            <small className="block truncate text-[11px] text-[#635a73]">
                              {[parentName, subName]
                                .filter(Boolean)
                                .join(' › ') || `Product #${pid}`}
                            </small>
                          </div>
                          {active && (
                            <Check
                              size={16}
                              className="text-[#6339b4]"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {!products.loading &&
                  !products.error &&
                  productList.length === 0 && (
                    <p className="text-xs text-[#635a73]">
                      No products found in this category.
                    </p>
                  )}
              </div>
            )}

            {selectedProductId && (
              <div className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#3a2b56]">
                  Variants for{' '}
                  {selectedProductName || `Product #${selectedProductId}`}
                </h3>
                {variants.loading && (
                  <p className="text-xs text-[#635a73]">Loading variants…</p>
                )}
                {variants.error && (
                  <div
                    className="flex items-center justify-between gap-2 rounded-lg border border-[#f3c4c4] bg-[#fff5f5] px-3 py-2 text-xs text-[#b42318]"
                    role="alert"
                  >
                    <span>{variants.error}</span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={variants.retry}
                    >
                      Retry
                    </Button>
                  </div>
                )}
                {!variants.loading && variantRows.length > 0 && (
                  <div className="overflow-hidden rounded-xl border border-[#e4ddef]">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Variant</TableHead>
                          <TableHead>SKU</TableHead>
                          <TableHead>Metal / Purity</TableHead>
                          <TableHead>Weight</TableHead>
                          <TableHead>Live Price</TableHead>
                          <TableHead>Stock</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Action</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {variantRows.map((v) => {
                          const choice = buildChoice(v);
                          if (!choice) return null;
                          const isSelected = selectedKeys.has(
                            variantKey(choice),
                          );
                          const inactive = choice.status !== 'ACTIVE';
                          return (
                            <TableRow key={choice.variantId}>
                              <TableCell>{choice.variantLabel}</TableCell>
                              <TableCell>{choice.sku}</TableCell>
                              <TableCell>
                                {[choice.metal, choice.purity]
                                  .filter(Boolean)
                                  .join(' · ') || '—'}
                              </TableCell>
                              <TableCell>
                                {choice.weight ? `${choice.weight} g` : '—'}
                              </TableCell>
                              <TableCell>
                                {choice.price != null
                                  ? price(choice.price)
                                  : '—'}
                              </TableCell>
                              <TableCell>
                                {choice.stock != null ? choice.stock : '—'}
                              </TableCell>
                              <TableCell>
                                <Badge
                                  variant={
                                    choice.status === 'ACTIVE'
                                      ? 'success'
                                      : 'secondary'
                                  }
                                >
                                  {choice.status}
                                </Badge>
                              </TableCell>
                              <TableCell>
                                {mode === 'multi' ? (
                                  <Button
                                    variant={isSelected ? 'destructive' : 'outline'}
                                    size="sm"
                                    disabled={inactive && !isSelected}
                                    onClick={() => toggleMulti(choice)}
                                  >
                                    {isSelected ? (
                                      <>
                                        <Trash2 size={13} /> Remove
                                      </>
                                    ) : (
                                      <>
                                        <Plus size={13} /> Add
                                      </>
                                    )}
                                  </Button>
                                ) : (
                                  <Button
                                    size="sm"
                                    disabled={inactive}
                                    onClick={() => onPickSingle?.(choice)}
                                  >
                                    <Check size={13} /> Select
                                  </Button>
                                )}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                )}
                {!variants.loading &&
                  !variants.error &&
                  variantRows.length === 0 && (
                    <p className="text-xs text-[#635a73]">
                      No variants available for this product.
                    </p>
                  )}
              </div>
            )}
          </>
        )}

        {mode === 'multi' && (
          <div className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#3a2b56]">
              Selected variants ({selected.length})
            </h3>
            {selected.length === 0 ? (
              <p className="text-xs text-[#635a73]">
                No eligible variants selected yet.
              </p>
            ) : (
              <div className="overflow-hidden rounded-xl border border-[#e4ddef]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Product</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>SKU</TableHead>
                      <TableHead>Metal / Purity</TableHead>
                      <TableHead>Weight</TableHead>
                      <TableHead>Stock</TableHead>
                      {!disabled && <TableHead>Action</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {selected.map((item) => (
                      <TableRow key={variantKey(item)}>
                        <TableCell>
                          <div className="flex items-center gap-2.5">
                            <CatalogueThumbnail
                              productId={item.productId}
                              initial={item.image}
                            />
                            <span className="font-medium">
                              {item.productName || `Product #${item.productId}`}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>
                          {[item.categoryName, item.subCategoryName]
                            .filter(Boolean)
                            .join(' › ') || '—'}
                        </TableCell>
                        <TableCell>{item.sku}</TableCell>
                        <TableCell>
                          {[item.metal, item.purity]
                            .filter(Boolean)
                            .join(' · ') || '—'}
                        </TableCell>
                        <TableCell>
                          {item.weight ? `${item.weight} g` : '—'}
                        </TableCell>
                        <TableCell>
                          {item.stock != null ? item.stock : '—'}
                        </TableCell>
                        {!disabled && (
                          <TableCell>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                onChangeSelected?.(
                                  selected.filter(
                                    (x) => variantKey(x) !== variantKey(item),
                                  ),
                                )
                              }
                            >
                              <Trash2 size={13} /> Remove
                            </Button>
                          </TableCell>
                        )}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
