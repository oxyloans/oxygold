import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  useRef,
} from "react";
import { useLocation } from "react-router-dom";
import { analytics } from "../analytics";
import {
  PhysicalGoldProduct,
  ProductVariant,
  firstProductImageUrl,
  resolveS3ImageUrl,
} from "./physicalGoldData";
import {
  AddItemToCart,
  decrementCartItems,
  fetchCustomerCartInfo,
  removeCartItem,
  fetchGoldSilverRateBreakdown,
  fetchProductImageURLs,
  AvailableCoupon,
  ApplyCouponResult,
  fetchAvailableCoupons,
  applyCouponApi,
} from "./physicalGoldService";

export class ProfileIncompleteError extends Error {
  readonly isProfileIncomplete = true;
  constructor(message: string) {
    super(message);
    this.name = "ProfileIncompleteError";
  }
}

interface CartItem {
  cartId?: number;
  variant: ProductVariant;
  product: PhysicalGoldProduct;
  quantity: number;
  makingFeeType?: "FIXED" | "PERCENTAGE" | string | null;
  makingFee?: number | null;
  makingCharge?: number | null;
  gstPercentageAmount?: number | null;
}

interface CartContextType {
  cartItems: CartItem[];
  addToCart: (
    product: PhysicalGoldProduct,
    variant: ProductVariant,
  ) => Promise<void>;
  incrementQuantity: (variantId: string) => Promise<void>;
  decrementQuantity: (
    variantId: string,
    cartId: number | undefined,
  ) => Promise<void>;
  removeFromCart: (variantId: string) => Promise<void>;
  clearCart: () => void;
  refreshCart: (addressId?: string | number) => Promise<boolean>;
  totalItems: number;
  cartSubtotal: number;
  totalGstCharges: number;
  totalMakingCharges: number;
  totalPayableAmount: number;
  totalHandlingCharges: number;
  totalCartItemWeight: number;
  deliveryFee: number;
  deliveryDistanceKm: number | null;
  ratePerKm: number | null;
  totalDiscountAmount: number;
  totalDiscountPercentage: number;
  cartNotification: { message: string; type: "success" | "error" } | null;
  dismissCartNotification: () => void;
  isLoading: boolean;

  // Available & Applied Coupons
  appliedCoupon: ApplyCouponResult | null;
  availableCoupons: AvailableCoupon[];
  isCouponsLoading: boolean;
  couponDiscountAmount: number;
  loadAvailableCoupons: () => Promise<AvailableCoupon[]>;
  applyCoupon: (code: string) => Promise<ApplyCouponResult>;
  removeAppliedCoupon: () => void;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

const GET_USER_ID = () => {
  const stored = localStorage.getItem("user");
  if (stored) {
    try {
      const user = JSON.parse(stored);
      return (
        user.data?.userId ?? user.data?.id ?? user.userId ?? user.id ?? null
      );
    } catch (e) {
      return null;
    }
  }
  return null;
};

export const isPhysicalGoldUserLoggedIn = () => Boolean(GET_USER_ID());

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const [totalItems, setTotalItems] = useState(0);
  const [cartSubtotal, setCartSubtotal] = useState(0);
  const [totalGstCharges, setTotalGstCharges] = useState(0);
  const [totalMakingCharges, setTotalMakingCharges] = useState(0);
  const [totalHandlingCharges, setTotalHandlingCharges] = useState(0);
  const [totalPayableAmount, setTotalPayableAmount] = useState(0);
  const [totalCartItemWeight, setTotalCartItemWeight] = useState(0);
  const [deliveryFee, setDeliveryFee] = useState(0);
  const [deliveryDistanceKm, setDeliveryDistanceKm] = useState<number | null>(
    null,
  );
  const [ratePerKm, setRatePerKm] = useState<number | null>(null);
  const [totalDiscountAmount, setTotalDiscountAmount] = useState(0);
  const [totalDiscountPercentage, setTotalDiscountPercentage] = useState(0);
  const [cartNotification, setCartNotification] = useState<{
    message: string;
    type: "success" | "error";
  } | null>(null);
  const selectedAddressIdRef = useRef<string | number | undefined>();
    const notificationTimerRef = useRef<number | null>(null);

    useEffect(() => {
        if (notificationTimerRef.current !== null) {
            window.clearTimeout(notificationTimerRef.current);
            notificationTimerRef.current = null;
        }
        if (cartNotification) {
            notificationTimerRef.current = window.setTimeout(() => {
                setCartNotification(null);
                notificationTimerRef.current = null;
            }, 3500);
        }
        return () => {
            if (notificationTimerRef.current !== null) {
                window.clearTimeout(notificationTimerRef.current);
                notificationTimerRef.current = null;
            }
        };
    }, [cartNotification]);

  const refreshCart = useCallback(async (addressId?: string | number) => {
    const userId = GET_USER_ID();
    if (!userId) return false;
    if (addressId !== undefined && addressId !== "")
      selectedAddressIdRef.current = addressId;

    try {
      setIsLoading(true);
      const data = await fetchCustomerCartInfo(
        userId,
        addressId ?? selectedAddressIdRef.current,
      );
      if (data?.itemsInCart) {
        const mappedItems: CartItem[] = await Promise.all(
          data.itemsInCart.map(async (item: any) => {
            const productImages = await fetchProductImageURLs(
              item.productId.toString(),
            );
            const imageUrl =
              firstProductImageUrl(productImages) ||
              resolveS3ImageUrl(item.imageUrl);

                        return {
                            cartId: item.cartId,
                            product: {
                                id: item.productId.toString(),
                                productName: item.productName,
                                imageUrl: imageUrl || "",
                                description: "",
                                priceRange: "",
                                subCategoryId: "",
                                status: item.status,
                            },
                            variant: {
                                id: item.productVariantId.toString(),
                                price: item.price,
                                mrp: Number(item.mrp ?? item.price) || 0,
                                savedAmount: Number(item.savedAmount ?? (item.mrp && item.mrp > item.price ? item.mrp - item.price : 0)) || 0,
                                purity: item.purity,
                                size: item.size,
                                weight: item.weight,
                                sku: "gram",
                                status: item.status,
                                stockQuantity: item.stockQuantity,
                            },
                            quantity: item.quantity,
                            makingFeeType: item.makingFeeType ?? null,
                            makingFee:
                              item.makingFee !== null && item.makingFee !== undefined
                                ? Number(item.makingFee)
                                : null,
                            makingCharge:
                              item.makingCharge !== null && item.makingCharge !== undefined
                                ? Number(item.makingCharge)
                                : null,
                            gstPercentageAmount:
                              item.gstPercentageAmount !== null &&
                              item.gstPercentageAmount !== undefined
                                ? Number(item.gstPercentageAmount)
                                : null,
                        };
                    })
                );
                setCartItems(mappedItems);
                setTotalItems(data.totalItemsInCart || 0);
                setCartSubtotal(data.totalCartValue || 0);
                setTotalGstCharges(data.totalGstCharges || 0);
                setTotalMakingCharges(data.totalMakingCharges || 0);
           setTotalHandlingCharges(data.totalHandlingCharges || 0);     
                setTotalPayableAmount(data.totalPayableAmount || 0);
                setTotalCartItemWeight(data.totalCartItemWeight || 0);
                setDeliveryFee(data.deliveryFee || 0);
                setDeliveryDistanceKm(data.deliveryDistanceKm ?? null);
                setRatePerKm(data.ratePerKm ?? null);
                setTotalDiscountAmount(Number(data.totalDiscountAmount ?? data.discountAmount ?? 0) || 0);
                setTotalDiscountPercentage(Number(data.totalDiscountPercentage ?? data.discountPercentage ?? 0) || 0);
                setCartNotification((prev) => (prev?.type === "error" ? null : prev));
                return true;
            }

            setCartItems([]);
            setTotalItems(0);
            setCartSubtotal(0);
            setTotalGstCharges(0);
            setTotalMakingCharges(0);
       setTotalHandlingCharges(0);         
            setTotalPayableAmount(0);
            setTotalCartItemWeight(0);
            setDeliveryFee(0);
            setDeliveryDistanceKm(null);
            setRatePerKm(null);
            setTotalDiscountAmount(0);
            setTotalDiscountPercentage(0);
            setCartNotification((prev) => (prev?.type === "error" ? null : prev));
            return true;
        } catch (err) {
            const message = err instanceof Error ? err.message : "Unable to refresh cart details.";
            console.error("Failed to refresh cart:", err);
            setCartNotification({ message, type: "error" });
            return false;
        } finally {
            setIsLoading(false);
        }
    }, []);

  const location = useLocation();
  const hasAutoFetchedRef = useRef(false);

  useEffect(() => {
    if (
      !location.pathname.startsWith("/physical-gold") ||
      hasAutoFetchedRef.current
    ) {
      return;
    }
    hasAutoFetchedRef.current = true;
    refreshCart();
  }, [location.pathname, refreshCart]);

  const calculateOptimisticTotals = useCallback(
    (items: CartItem[], currentDeliveryFee: number = 0) => {
      let itemsCount = 0;
      let subtotal = 0;
      let totalWeight = 0;
      let silverGstAmount = 0;
      let goldGstAmount = 0;

      items.forEach((item) => {
        const qty = item.quantity;
        const price = Number(item.variant?.price) || 0;
        const weight = Number(item.variant?.weight) || 0;
        const isSilver =
          /silver/i.test(item.product?.productName || "") ||
          /silver/i.test(item.variant?.purity || "");

        itemsCount += qty;
        subtotal += price * qty;
        totalWeight += weight * qty;

        const gst = price * qty * 0.03;
        if (isSilver) {
          silverGstAmount += gst;
        } else {
          goldGstAmount += gst;
        }
      });

      const gstCharges =
        Math.round((silverGstAmount + goldGstAmount) * 100) / 100;
      // Silver GST waiver discount:
      const discountAmount = Math.round(silverGstAmount * 100) / 100;
      const makingCharges = 0;
      const payableAmount =
        Math.round(
          (subtotal +
            gstCharges +
            makingCharges +
            currentDeliveryFee -
            discountAmount) *
            100,
        ) / 100;

      return {
        totalItems: itemsCount,
        cartSubtotal: subtotal,
        totalGstCharges: gstCharges,
        totalMakingCharges: makingCharges,
        totalHandlingCharges: totalHandlingCharges,
        totalPayableAmount: payableAmount,
        totalCartItemWeight: totalWeight,
        totalDiscountAmount: discountAmount,
      };
    },
    [],
  );

  const applyOptimisticCart = useCallback(
    (newItems: CartItem[]) => {
      setCartItems(newItems);
      const totals = calculateOptimisticTotals(newItems, deliveryFee);
      setTotalItems(totals.totalItems);
      setCartSubtotal(totals.cartSubtotal);
      setTotalGstCharges(totals.totalGstCharges);
      setTotalMakingCharges(totals.totalMakingCharges);
      setTotalHandlingCharges(totals.totalHandlingCharges);

      setTotalPayableAmount(totals.totalPayableAmount);
      setTotalCartItemWeight(totals.totalCartItemWeight);
      setTotalDiscountAmount(totals.totalDiscountAmount);
    },
    [calculateOptimisticTotals, deliveryFee],
  );

  const addToCart = useCallback(
    async (product: PhysicalGoldProduct, variant: ProductVariant) => {
      const userId = GET_USER_ID();

      if (!userId) {
        sessionStorage.setItem(
          "redirectAfterLogin",
          window.location.pathname + window.location.search,
        );
        window.location.assign("/login");
        return;
      }

      const existing = cartItems.find((i) => i.variant.id === variant.id);
      const newItems = existing
        ? cartItems.map((i) =>
            i.variant.id === variant.id
              ? { ...i, quantity: i.quantity + 1 }
              : i,
          )
        : [...cartItems, { product, variant, quantity: 1 }];

      applyOptimisticCart(newItems);

      try {
        const response = await AddItemToCart({
          userId: userId,
          productId: parseInt(product.id),
          quantity: 1,
          productVariantId: parseInt(variant.id),
        });
        const refreshed = await refreshCart();
        if (refreshed) {
          analytics.trackAddToCart({
            item_id: String(product.id),
            item_name: product.productName,
            item_category: product.categoryName,
            item_variant: `${variant.purity || ''} ${variant.weight || ''}g`.trim(),
            price: Number(variant.price || 0),
            quantity: 1,
          });
          setCartNotification({
            message:
              response?.message ||
              response?.data?.message ||
              "Item added to cart successfully.",
            type: "success",
          });
        }
      } catch (err) {
        await refreshCart();
        const message =
          err instanceof Error ? err.message : "Failed to add item to cart.";
        const isProfileError = /complete your profile/i.test(message);
        setCartNotification({ message, type: "error" });
        throw isProfileError ? new ProfileIncompleteError(message) : err;
      }
    },
    [cartItems, applyOptimisticCart, refreshCart],
  );

  const incrementQuantity = useCallback(
    async (variantId: string) => {
      const userId = GET_USER_ID();
      const item = cartItems.find((i) => i.variant.id === variantId);
      if (!item) return;

      const newItems = cartItems.map((ci) =>
        ci.variant.id === variantId ? { ...ci, quantity: ci.quantity + 1 } : ci,
      );
      applyOptimisticCart(newItems);

      if (userId) {
        try {
          const response = await AddItemToCart({
            userId: userId,
            productId: parseInt(item.product.id),
            productName: item.product.productName,
            productType: "PHYSICAL_GOLD",
            quantity: 1,
            status: 1,
            price: item.variant.price,
            productVariantId: parseInt(variantId),
          });
          const refreshed = await refreshCart();
          if (refreshed) {
            setCartNotification({
              message:
                response?.message ||
                response?.data?.message ||
                "Cart item updated successfully.",
              type: "success",
            });
          }
        } catch (err) {
          console.error("Failed to increment on server:", err);
          await refreshCart();
        }
      }
    },
    [cartItems, applyOptimisticCart, refreshCart],
  );

  const decrementQuantity = useCallback(
    async (variantId: string, cartId: number | undefined) => {
      const userId = GET_USER_ID();
      const item = cartItems.find((i) => i.variant.id === variantId);
      if (!item) return;

      const isLastItem = item.quantity === 1;

      const newItems = cartItems
        .map((ci) =>
          ci.variant.id === variantId
            ? { ...ci, quantity: ci.quantity - 1 }
            : ci,
        )
        .filter((ci) => ci.quantity > 0);

      applyOptimisticCart(newItems);

      if (newItems.length === 0) {
        setTotalItems(0);
        setCartSubtotal(0);
        setTotalGstCharges(0);
        setTotalMakingCharges(0);
        setTotalHandlingCharges(0);

        setTotalPayableAmount(0);
        setTotalCartItemWeight(0);
        setDeliveryFee(0);
        setDeliveryDistanceKm(null);
        setRatePerKm(null);
        setTotalDiscountAmount(0);
        setTotalDiscountPercentage(0);
      }

      if (userId) {
        try {
          const response = await decrementCartItems({
            userId: userId,
            id: cartId || item.cartId,
            productId: parseInt(item.product.id),
            productVariantId: parseInt(variantId),
            quantity: 1,
          });
          if (!isLastItem) {
            const refreshed = await refreshCart();
            if (!refreshed) return;
          }
          setCartNotification({
            message:
              response?.message ||
              response?.data?.message ||
              "Cart item updated successfully.",
            type: "success",
          });
        } catch (err) {
          console.error("Failed to decrement on server:", err);
        }
      }
    },
    [cartItems, applyOptimisticCart, refreshCart],
  );

  const removeFromCart = useCallback(
    async (variantId: string) => {
      const userId = GET_USER_ID();
      const item = cartItems.find((i) => i.variant.id === variantId);
      if (!item) return;

      analytics.trackRemoveFromCart({
        item_id: String(item.product.id),
        item_name: item.product.productName,
        item_category: item.product.categoryName,
        item_variant: `${item.variant.purity || ''} ${item.variant.weight || ''}g`.trim(),
        price: Number(item.variant.price || 0),
        quantity: item.quantity,
      });

      const newItems = cartItems.filter((i) => i.variant.id !== variantId);
      applyOptimisticCart(newItems);

      if (newItems.length === 0) {
        setTotalItems(0);
        setCartSubtotal(0);
        setTotalGstCharges(0);
        setTotalMakingCharges(0);
        setTotalHandlingCharges(0);
        setTotalPayableAmount(0);
        setTotalCartItemWeight(0);
        setDeliveryFee(0);
        setDeliveryDistanceKm(null);
        setRatePerKm(null);
        setTotalDiscountAmount(0);
        setTotalDiscountPercentage(0);
      }

      if (userId && (item.cartId || item.variant?.id)) {
        try {
          if (item.cartId) {
            await removeCartItem(item.cartId, userId);
          }
        } catch (err) {
          console.error("Failed to remove item from cart:", err);
        } finally {
          if (newItems.length > 0) {
            await refreshCart();
          }
        }
      }
    },
    [cartItems, applyOptimisticCart, refreshCart],
  );

  // Coupons State
  const [appliedCoupon, setAppliedCoupon] = useState<ApplyCouponResult | null>(
    null,
  );
  const [availableCoupons, setAvailableCoupons] = useState<AvailableCoupon[]>(
    [],
  );
  const [isCouponsLoading, setIsCouponsLoading] = useState<boolean>(false);
  const [couponDiscountAmount, setCouponDiscountAmount] = useState<number>(0);

  const loadAvailableCoupons = useCallback(async () => {
    try {
      setIsCouponsLoading(true);
      const list = await fetchAvailableCoupons();
      setAvailableCoupons(list);
      return list;
    } catch (err: any) {
      console.error("Failed to load available coupons:", err);
      return [];
    } finally {
      setIsCouponsLoading(false);
    }
  }, []);

  const applyCoupon = useCallback(async (code: string) => {
    try {
      const result = await applyCouponApi(code);
      setAppliedCoupon(result);
      setCouponDiscountAmount(Number(result.discountAmount || 0));
      analytics.trackButtonClick('apply_coupon', 'cart', { coupon_code: result.couponCode, discount_amount: Number(result.discountAmount || 0) });
      setCartNotification({
        message:
          result.message ||
          `Coupon '${result.couponCode}' applied successfully! Saved ₹${result.discountAmount}`,
        type: "success",
      });
      return result;
    } catch (err: any) {
      throw err;
    }
  }, []);

  const removeAppliedCoupon = useCallback(() => {
    analytics.trackButtonClick('remove_coupon', 'cart');
    setAppliedCoupon(null);
    setCouponDiscountAmount(0);
    setCartNotification({ message: "Coupon removed.", type: "success" });
  }, []);

  const clearCart = useCallback(() => {
    setCartItems([]);
    setTotalItems(0);
    setCartSubtotal(0);
    setTotalGstCharges(0);
    setTotalMakingCharges(0);
    setTotalHandlingCharges(0);

    setTotalPayableAmount(0);
    setTotalCartItemWeight(0);
    setDeliveryFee(0);
    setDeliveryDistanceKm(null);
    setRatePerKm(null);
    setTotalDiscountAmount(0);
    setTotalDiscountPercentage(0);
    setAppliedCoupon(null);
    setCouponDiscountAmount(0);
  }, []);

  const dismissCartNotification = useCallback(() => {
    setCartNotification(null);
  }, []);

  return (
    <CartContext.Provider
      value={{
        cartItems,
        addToCart,
        incrementQuantity,
        decrementQuantity,
        removeFromCart,
        clearCart,
        refreshCart,
        totalItems,
        cartSubtotal,
        totalGstCharges,
        totalMakingCharges,
        totalPayableAmount,

        totalHandlingCharges,
        totalCartItemWeight,
        deliveryFee,
        deliveryDistanceKm,
        ratePerKm,
        totalDiscountAmount,
        totalDiscountPercentage,
        cartNotification,
        dismissCartNotification,
        isLoading,

        // Coupons
        appliedCoupon,
        availableCoupons,
        isCouponsLoading,
        couponDiscountAmount,
        loadAvailableCoupons,
        applyCoupon,
        removeAppliedCoupon,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (context === undefined) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return context;
};
