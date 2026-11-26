"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, Minus, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  useHubtelLabConfigQuery,
  useHubtelQueryBundlesMutation,
  useHubtelTestDataBundleMutation,
} from "@/store/admin-api";
import { isValidHubtelGhanaMobile, toHubtelInternationalFormat } from "@/lib/ghana-phone";
import {
  addBundleToCart,
  cartPackCount,
  cartTotalGhs,
  filterHubtelBundles,
  MAX_ADMIN_DATA_BUNDLE_QUANTITY,
  removeCartLine,
  roundGhs,
  setCartLineQuantity,
  singleBundleCheckout,
  type DataBundleCartLine,
  type HubtelBundleOption,
} from "@/lib/hubtel-data-bundle-cart";
import {
  extractHubtelCommissionMeta,
  extractHubtelTransactionSnapshot,
  formatAdminMutationError as failMsg,
  readAdminField,
} from "@/lib/admin-api-envelope";
import type { HubtelTestTransactionSnapshot } from "@/components/hubtel/hubtel-test-followup";

export type { HubtelBundleOption };

type HubtelDataBundlesCardProps = {
  network: string;
  onNetworkChange: (network: string) => void;
  prefetchDest: string;
  onPrefetchDestChange: (value: string) => void;
  checkoutBusy: boolean;
  anyCheckoutBusy: boolean;
  payDirectBusy?: boolean;
  onCheckout: (
    body: Record<string, unknown>,
  ) => Promise<{ recipientName: string | null } | void>;
  onPayDirect?: (
    body: Record<string, unknown>,
    recipient: string,
    pendingHint: string,
  ) => Promise<HubtelTestTransactionSnapshot | null>;
  onCommissionTransaction?: (payload: unknown) => HubtelTestTransactionSnapshot | null;
};

function normalizePhoneInput(value: string): string {
  return toHubtelInternationalFormat(value);
}

function dataOrderBody(params: {
  network: string;
  recipient: string;
  bundle: DataBundleCartLine;
  quantity: number;
  payerPhone: string;
}): Record<string, unknown> {
  const total = roundGhs(params.bundle.amountGhs * params.quantity);
  return {
    product: "data",
    network: params.network,
    service_type: `data_${params.network}`,
    recipient: params.recipient,
    delivery_amount: total,
    charged_amount: total,
    data_bundle_id: params.bundle.bundleId,
    quantity: params.quantity,
    payer_phone: params.payerPhone,
    payee_phone: params.payerPhone,
    description:
      params.quantity > 1
        ? `${params.quantity}× ${params.bundle.displayName} for ${params.recipient}`
        : `${params.bundle.displayName} for ${params.recipient}`,
  };
}

export function HubtelDataBundlesCard({
  network,
  onNetworkChange,
  prefetchDest,
  onPrefetchDestChange,
  checkoutBusy,
  anyCheckoutBusy,
  payDirectBusy = false,
  onCheckout,
  onPayDirect,
  onCommissionTransaction,
}: HubtelDataBundlesCardProps): React.ReactElement {
  const { data: labConfig } = useHubtelLabConfigQuery();
  const [qBundle, { isLoading: bundleQuerying }] = useHubtelQueryBundlesMutation();
  const [testDataBundleDirect, { isLoading: directSending }] = useHubtelTestDataBundleMutation();

  const [bundles, setBundles] = useState<HubtelBundleOption[] | null>(null);
  const [bundleFilter, setBundleFilter] = useState("");
  const [cart, setCart] = useState<DataBundleCartLine[]>([]);
  const [recipient, setRecipient] = useState("");
  const [momoPhone, setMomoPhone] = useState("");
  const [verifiedName, setVerifiedName] = useState<string | null>(null);
  const [walletBusy, setWalletBusy] = useState(false);

  const filteredBundles = useMemo(
    () => filterHubtelBundles(bundles ?? [], bundleFilter),
    [bundles, bundleFilter],
  );
  const packCount = cartPackCount(cart);
  const totalGhs = cartTotalGhs(cart);
  const unified = singleBundleCheckout(cart);
  const labPhone = labConfig?.prefetch_phone?.trim() ?? "";

  async function loadBundles(dest: string, net: string): Promise<void> {
    const destination = normalizePhoneInput(dest);
    if (!isValidHubtelGhanaMobile(destination)) {
      toast.error("Enter a valid Ghana mobile to load the catalogue (e.g. 0548496120).");
      return;
    }
    const payload = await qBundle({
      destination,
      network: net,
    }).unwrap();
    const bundleList = readAdminField<HubtelBundleOption[]>(payload, "bundles") ?? [];
    const bundleCount = readAdminField<number>(payload, "bundle_count") ?? bundleList.length;
    setBundles(bundleList);
    setCart([]);
    if (bundleList.length === 0) {
      toast.message("No bundles returned — inspect server logs / Hubtel raw response.");
    } else {
      toast.success(`Loaded ${bundleCount} bundle(s).`);
    }
  }

  useEffect(() => {
    if (labPhone && !prefetchDest) {
      onPrefetchDestChange(labPhone);
    }
    if (labPhone && !momoPhone) {
      setMomoPhone(labPhone);
    }
  }, [labPhone, prefetchDest, onPrefetchDestChange, momoPhone]);

  useEffect(() => {
    const phone = prefetchDest.trim();
    if (phone.length < 9) {
      return;
    }
    void loadBundles(phone, network).catch((error) => {
      toast.error(failMsg(error));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [network]);

  const actionsBusy = directSending || checkoutBusy || payDirectBusy || walletBusy;

  function requirePhones(): { recipientNumber: string; payerNumber: string } | null {
    const recipientNumber = normalizePhoneInput(recipient);
    const payerNumber = normalizePhoneInput(momoPhone);
    if (!isValidHubtelGhanaMobile(recipientNumber)) {
      toast.error("Enter a valid recipient number (the SIM that gets the data).");
      return null;
    }
    if (!isValidHubtelGhanaMobile(payerNumber)) {
      toast.error("Enter your MoMo number (the wallet that pays).");
      return null;
    }
    if (cart.length === 0) {
      toast.error("Add at least one bundle to the cart.");
      return null;
    }
    setRecipient(recipientNumber);
    setMomoPhone(payerNumber);
    return { recipientNumber, payerNumber };
  }

  async function payUnifiedOrEach(
    recipientNumber: string,
    payerNumber: string,
  ): Promise<void> {
    if (!onPayDirect) {
      return;
    }
    if (unified) {
      await onPayDirect(
        dataOrderBody({
          network,
          recipient: recipientNumber,
          bundle: unified.bundle,
          quantity: unified.quantity,
          payerPhone: payerNumber,
        }),
        recipientNumber,
        unified.quantity > 1
          ? `MoMo prompt sent for ${unified.quantity} packs (GHS ${roundGhs(totalGhs).toFixed(2)}). Approve on your phone.`
          : "MoMo prompt sent. Approve on your phone — bundle delivers after payment.",
      );
      return;
    }
    toast.message(
      `Mixed cart: ${cart.length} MoMo prompts (one per bundle type). Approve each on your phone.`,
    );
    for (const [index, line] of cart.entries()) {
      const snapshot = await onPayDirect(
        dataOrderBody({
          network,
          recipient: recipientNumber,
          bundle: line,
          quantity: line.quantity,
          payerPhone: payerNumber,
        }),
        recipientNumber,
        `MoMo prompt ${index + 1}/${cart.length}: ${line.quantity}× ${line.displayName}. Approve on your phone.`,
      );
      if (!snapshot) {
        toast.error(`Stopped after bundle ${index + 1} of ${cart.length}.`);
        return;
      }
    }
  }

  async function sendFromWallet(recipientNumber: string): Promise<void> {
    setWalletBusy(true);
    try {
      const lines = unified
        ? [{ ...unified.bundle, quantity: unified.quantity }]
        : cart;
      for (const line of lines) {
        const copies = Math.max(1, line.quantity);
        for (let copyIndex = 0; copyIndex < copies; copyIndex += 1) {
          const payload = await testDataBundleDirect({
            destination: recipientNumber,
            amount: line.amountGhs,
            bundle: line.bundleId,
            network,
          }).unwrap();
          onCommissionTransaction?.(payload);
          const transaction = extractHubtelTransactionSnapshot(payload);
          const hubtelMeta = extractHubtelCommissionMeta(payload);
          const ref = transaction?.client_reference ?? "ok";
          if (hubtelMeta?.pending || transaction?.response_code === "0001") {
            toast.success(`Hubtel accepted (pending). Ref ${ref}.`);
          } else {
            toast.success(`Sent ${line.displayName}. Ref ${ref}.`);
          }
        }
      }
    } finally {
      setWalletBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div className="space-y-1">
          <CardTitle className="text-base">Data bundles</CardTitle>
          <p className="text-muted-foreground text-sm font-normal">
            Stack packs (same bundle up to {MAX_ADMIN_DATA_BUNDLE_QUANTITY} in one MoMo). Recipient
            gets the data; your MoMo pays.
          </p>
        </div>
        {verifiedName ? (
          <div className="text-right">
            <p className="text-muted-foreground text-xs">Verified name</p>
            <p className="text-sm font-medium">{verifiedName}</p>
          </div>
        ) : null}
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {labPhone ? (
          <p className="text-muted-foreground text-xs">
            Catalogue / default MoMo: <span className="font-mono">{labPhone}</span>
          </p>
        ) : (
          <p className="text-xs text-amber-800 dark:text-amber-200">
            No default phone in lab config. Enter a number to load bundles, and set your MoMo below.
          </p>
        )}
        <div className="grid gap-3 md:grid-cols-2">
          <div className="space-y-2">
            <Label>Catalogue number (Hubtel list, not the recipient)</Label>
            <Input
              value={prefetchDest}
              onChange={(event) => {
                onPrefetchDestChange(event.target.value);
              }}
              onBlur={(event) => {
                const normalized = normalizePhoneInput(event.target.value);
                if (normalized && normalized !== event.target.value.trim()) {
                  onPrefetchDestChange(normalized);
                }
              }}
              placeholder="0548496120"
            />
          </div>
          <div className="space-y-2">
            <Label>Network</Label>
            <select
              className="border-input bg-background h-9 rounded-md border px-3 text-sm"
              value={network}
              onChange={(event) => {
                onNetworkChange(event.target.value);
              }}
            >
              <option value="mtn">mtn</option>
              <option value="telecel">telecel</option>
              <option value="at">at</option>
              <option value="broadband_telecel">broadband_telecel</option>
            </select>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          disabled={bundleQuerying || !prefetchDest.trim()}
          onClick={() => {
            void loadBundles(prefetchDest, network).catch((error) => {
              toast.error(failMsg(error));
            });
          }}
        >
          {bundleQuerying ? (
            <>
              <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
              Loading…
            </>
          ) : (
            "Reload bundles"
          )}
        </Button>
        {bundles && bundles.length > 0 ? (
          <div className="space-y-2">
            <Label htmlFor="hubtel-bundle-filter">Find a pack (e.g. 400, 50, MB)</Label>
            <Input
              id="hubtel-bundle-filter"
              value={bundleFilter}
              onChange={(event) => {
                setBundleFilter(event.target.value);
              }}
              placeholder="400 MB, 50, weekly…"
            />
            <div className="max-h-64 overflow-auto rounded-md border">
              <ul className="divide-y">
                {filteredBundles.slice(0, 100).map((bundle) => (
                  <li key={bundle.listKey}>
                    <div className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{bundle.displayName}</p>
                        <p className="text-muted-foreground font-mono text-xs">
                          GHS {bundle.amountGhs.toFixed(2)}
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={packCount >= MAX_ADMIN_DATA_BUNDLE_QUANTITY}
                        onClick={() => {
                          setCart((current) => addBundleToCart(current, bundle));
                        }}
                      >
                        Add
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
            {filteredBundles.length === 0 ? (
              <p className="text-muted-foreground text-xs">No bundles match that filter.</p>
            ) : null}
          </div>
        ) : null}

        {cart.length > 0 ? (
          <div className="space-y-3 rounded-md border p-3">
            <p className="text-sm font-medium">Cart</p>
            <ul className="divide-y rounded-md border">
              {cart.map((line) => (
                <li key={line.listKey} className="flex items-center gap-2 px-3 py-2 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="truncate">{line.displayName}</p>
                    <p className="text-muted-foreground font-mono text-xs">
                      GHS {roundGhs(line.amountGhs * line.quantity).toFixed(2)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={`Fewer ${line.displayName}`}
                      onClick={() => {
                        setCart((current) =>
                          setCartLineQuantity(current, line.listKey, line.quantity - 1),
                        );
                      }}
                    >
                      <Minus className="size-4" />
                    </Button>
                    <span className="w-6 text-center font-mono text-xs">{line.quantity}</span>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={`More ${line.displayName}`}
                      disabled={packCount >= MAX_ADMIN_DATA_BUNDLE_QUANTITY}
                      onClick={() => {
                        setCart((current) =>
                          setCartLineQuantity(current, line.listKey, line.quantity + 1),
                        );
                      }}
                    >
                      <Plus className="size-4" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={`Remove ${line.displayName}`}
                      onClick={() => {
                        setCart((current) => removeCartLine(current, line.listKey));
                      }}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
            <p className="text-sm">
              {packCount} pack{packCount === 1 ? "" : "s"} ·{" "}
              <span className="font-mono">GHS {roundGhs(totalGhs).toFixed(2)}</span>
              {unified ? null : (
                <span className="text-muted-foreground">
                  {" "}
                  · mixed types → one MoMo prompt each
                </span>
              )}
            </p>
            <div className="grid gap-3 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="data-recipient">Recipient (gets the data)</Label>
                <Input
                  id="data-recipient"
                  value={recipient}
                  onChange={(event) => {
                    setRecipient(event.target.value);
                    setVerifiedName(null);
                  }}
                  onBlur={(event) => {
                    const normalized = normalizePhoneInput(event.target.value);
                    if (normalized && normalized !== event.target.value.trim()) {
                      setRecipient(normalized);
                    }
                  }}
                  placeholder="054… or 233…"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="data-momo">Your MoMo (you pay)</Label>
                <Input
                  id="data-momo"
                  value={momoPhone}
                  onChange={(event) => {
                    setMomoPhone(event.target.value);
                  }}
                  onBlur={(event) => {
                    const normalized = normalizePhoneInput(event.target.value);
                    if (normalized && normalized !== event.target.value.trim()) {
                      setMomoPhone(normalized);
                    }
                  }}
                  placeholder="Your wallet number"
                />
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <Button
                type="button"
                disabled={actionsBusy || anyCheckoutBusy || !onPayDirect}
                onClick={() => {
                  const phones = requirePhones();
                  if (!phones) {
                    return;
                  }
                  void payUnifiedOrEach(phones.recipientNumber, phones.payerNumber).catch(
                    (error) => {
                      toast.error(failMsg(error));
                    },
                  );
                }}
              >
                {payDirectBusy ? (
                  <>
                    <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
                    Sending MoMo prompt…
                  </>
                ) : (
                  `Pay GHS ${roundGhs(totalGhs).toFixed(2)} with my MoMo`
                )}
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={actionsBusy || anyCheckoutBusy || !unified}
                onClick={() => {
                  const phones = requirePhones();
                  if (!phones || !unified) {
                    return;
                  }
                  void onCheckout({
                    ...dataOrderBody({
                      network,
                      recipient: phones.recipientNumber,
                      bundle: unified.bundle,
                      quantity: unified.quantity,
                      payerPhone: phones.payerNumber,
                    }),
                    payee_phone: phones.payerNumber,
                  }).then((result) => {
                    if (result?.recipientName) {
                      setVerifiedName(result.recipientName);
                    }
                  });
                }}
              >
                {checkoutBusy ? (
                  <>
                    <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
                    Processing…
                  </>
                ) : (
                  "Online checkout (browser) + deliver"
                )}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={actionsBusy || anyCheckoutBusy}
                onClick={() => {
                  const phones = requirePhones();
                  if (!phones) {
                    return;
                  }
                  void sendFromWallet(phones.recipientNumber).catch((error) => {
                    toast.error(failMsg(error));
                  });
                }}
              >
                {walletBusy || directSending ? (
                  <>
                    <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
                    Sending…
                  </>
                ) : (
                  "Send from Hubtel wallet (no MoMo)"
                )}
              </Button>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
