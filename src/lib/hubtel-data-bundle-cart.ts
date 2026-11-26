/** Same cap as core `MAX_DATA_BUNDLE_QUANTITY` — one Hubtel data payment. */
export const MAX_ADMIN_DATA_BUNDLE_QUANTITY = 10;

export type HubtelBundleOption = {
  bundleId: string;
  displayName: string;
  amountGhs: number;
  listKey: string;
};

export type DataBundleCartLine = {
  listKey: string;
  bundleId: string;
  displayName: string;
  amountGhs: number;
  quantity: number;
};

export function filterHubtelBundles(
  bundles: HubtelBundleOption[],
  query: string,
): HubtelBundleOption[] {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return bundles;
  }
  return bundles.filter((bundle) => {
    const haystack = `${bundle.displayName} ${bundle.amountGhs} ${bundle.bundleId}`.toLowerCase();
    return haystack.includes(needle);
  });
}

export function addBundleToCart(
  cart: DataBundleCartLine[],
  bundle: HubtelBundleOption,
): DataBundleCartLine[] {
  const existing = cart.find((line) => line.listKey === bundle.listKey);
  if (existing) {
    return setCartLineQuantity(cart, bundle.listKey, existing.quantity + 1);
  }
  const nextPackCount = cartPackCount(cart) + 1;
  if (nextPackCount > MAX_ADMIN_DATA_BUNDLE_QUANTITY) {
    return cart;
  }
  return [
    ...cart,
    {
      listKey: bundle.listKey,
      bundleId: bundle.bundleId,
      displayName: bundle.displayName,
      amountGhs: bundle.amountGhs,
      quantity: 1,
    },
  ];
}

export function setCartLineQuantity(
  cart: DataBundleCartLine[],
  listKey: string,
  quantity: number,
): DataBundleCartLine[] {
  if (quantity < 1) {
    return removeCartLine(cart, listKey);
  }
  const current = cart.find((line) => line.listKey === listKey);
  if (!current) {
    return cart;
  }
  const others = cartPackCount(cart) - current.quantity;
  const nextQuantity = Math.min(quantity, MAX_ADMIN_DATA_BUNDLE_QUANTITY - others);
  if (nextQuantity < 1) {
    return removeCartLine(cart, listKey);
  }
  return cart.map((line) =>
    line.listKey === listKey ? { ...line, quantity: nextQuantity } : line,
  );
}

export function removeCartLine(
  cart: DataBundleCartLine[],
  listKey: string,
): DataBundleCartLine[] {
  return cart.filter((line) => line.listKey !== listKey);
}

export function cartPackCount(cart: DataBundleCartLine[]): number {
  return cart.reduce((sum, line) => sum + line.quantity, 0);
}

export function cartTotalGhs(cart: DataBundleCartLine[]): number {
  return cart.reduce((sum, line) => sum + line.amountGhs * line.quantity, 0);
}

/**
 * One Hubtel data order can only repeat the same bundle. Mixed carts need
 * one payment per line.
 */
export function singleBundleCheckout(
  cart: DataBundleCartLine[],
): { bundle: DataBundleCartLine; quantity: number } | null {
  if (cart.length === 0) {
    return null;
  }
  const firstBundleId = cart[0]?.bundleId;
  if (!firstBundleId || cart.some((line) => line.bundleId !== firstBundleId)) {
    return null;
  }
  const quantity = cartPackCount(cart);
  const firstLine = cart[0];
  if (!firstLine || quantity < 1) {
    return null;
  }
  return { bundle: firstLine, quantity };
}

export function roundGhs(amount: number): number {
  return Math.round(amount * 100) / 100;
}
